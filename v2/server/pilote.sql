-- Installation unique sur le projet existant Vital Protect. Alternative à 001.
-- N'écrit dans aucune table historique. L'unique admin confirmé est repris
-- par son identifiant Auth, après contrôle de la liste des administrateurs.
begin;
do $guard$
begin
  if to_regnamespace('vp_v2_private') is not null or exists (
    select 1 from pg_catalog.pg_proc where pronamespace='public'::regnamespace
    and left(proname,6)='vp_v2_'
  ) then raise exception 'Installation V2 déjà présente ou conflit de noms.'; end if;
  if not exists (select 1 from pg_roles where rolname='service_role' and rolbypassrls)
    then raise exception 'Rôle serveur incompatible.'; end if;
end;
$guard$;

create schema vp_v2_private;
revoke all on schema vp_v2_private from public, anon, authenticated, service_role;

-- Le document métier est indépendant des identifiants Auth et des rôles.
create table vp_v2_private.document (
  singleton boolean primary key default true check (singleton),
  revision bigint not null default 0 check (revision >= 0),
  payload jsonb not null check (
    jsonb_typeof(payload) = 'object'
    and payload ?& array['trainers', 'stages', 'registrations', 'requests']
    and payload - array['trainers', 'stages', 'registrations', 'requests'] = '{}'::jsonb
    and jsonb_typeof(payload -> 'trainers') = 'array'
    and jsonb_typeof(payload -> 'stages') = 'array'
    and jsonb_typeof(payload -> 'registrations') = 'array'
    and jsonb_typeof(payload -> 'requests') = 'array'
  )
);
insert into vp_v2_private.document(payload)
values ('{"trainers":[],"stages":[],"registrations":[],"requests":[]}'::jsonb);

create table vp_v2_private.accounts (
  user_id uuid primary key,
  access_role text not null check (access_role in ('admin','trainer')),
  trainer_id uuid unique,
  active boolean not null default true,
  check ((access_role = 'trainer') = (trainer_id is not null))
);

alter table vp_v2_private.document enable row level security;
alter table vp_v2_private.accounts enable row level security;
revoke all on all tables in schema vp_v2_private from public, anon, authenticated, service_role;


-- Aucun accès direct depuis le navigateur, même avec une session Auth.
grant usage on schema vp_v2_private to service_role;
grant select, update on vp_v2_private.document to service_role;
grant select, update (active) on vp_v2_private.accounts to service_role;

do $bootstrap$
declare
  owner_id uuid;
begin
  select distinct u.id into strict owner_id
  from auth.users u join public.admin_users a on lower(a.email) = lower(u.email)
  where a.role = 'admin' and u.email_confirmed_at is not null
    and u.deleted_at is null and not coalesce(u.is_anonymous,false)
    and (u.banned_until is null or u.banned_until<=now());
  insert into vp_v2_private.accounts(user_id,access_role) values (owner_id,'admin');
end;
$bootstrap$;

-- Autorisation calculée côté base, sans utiliser les métadonnées modifiables
-- du compte Auth. Un utilisateur inconnu ou désactivé a un rôle SQL nul.
create function vp_v2_private.actor_for(p_user uuid)
returns jsonb language sql stable security invoker set search_path = '' as $actor$
  select case when p_user is null then jsonb_build_object('role', 'guest')
    else (
      select case when access_role = 'trainer'
        then jsonb_build_object('role','trainer','trainerId',trainer_id)
        else jsonb_build_object('role','admin') end
      from vp_v2_private.accounts where user_id = p_user and active
    )
  end;
$actor$;
revoke all on function vp_v2_private.actor_for(uuid) from public, anon, authenticated, service_role;


grant execute on function vp_v2_private.actor_for(uuid) to service_role;

-- Le seul accès aux identités Auth est privé et limité à un rattachement.
-- Un compte créé ou confirmé ultérieurement ne reçoit aucun droit implicite.
create function vp_v2_private.link_trainer(p_admin uuid,p_email text,p_name text)
returns text language plpgsql volatile security definer set search_path = '' as $link$
declare
  target uuid;
  trainer uuid := gen_random_uuid();
  profile jsonb;
begin
  perform 1 from vp_v2_private.accounts
    where user_id=p_admin and access_role='admin' and active for share;
  if not found then return 'forbidden'; end if;
  if p_email is null or char_length(btrim(p_email)) not between 4 and 180
    or p_name is null or char_length(btrim(p_name)) not between 2 and 100
    then return 'unavailable'; end if;
  begin
    select u.id into strict target from auth.users u
      where lower(u.email)=lower(btrim(p_email))
        and u.email_confirmed_at is not null and u.deleted_at is null
        and not coalesce(u.is_anonymous,false)
        and (u.banned_until is null or u.banned_until<=now());
  exception when no_data_found or too_many_rows then return 'unavailable';
  end;
  insert into vp_v2_private.accounts(user_id,access_role,trainer_id)
    values (target,'trainer',trainer) on conflict (user_id) do nothing;
  if not found then
    if exists (select 1 from vp_v2_private.accounts where user_id=target and active and access_role='trainer')
      then return 'exists'; end if;
    return 'unavailable';
  end if;
  profile := jsonb_build_object(
    'id',trainer,'name',btrim(p_name),'city','','zip','','lat',null,'lng',null,
    'email','','phone','','bio','','photo','','visible',false,'qualifications','{}'::jsonb);
  update vp_v2_private.document
    set payload=jsonb_set(payload,'{trainers}',(payload->'trainers')||jsonb_build_array(profile)),
        revision=revision+1 where singleton;
  if not found then raise exception 'Document absent.'; end if;
  return 'linked';
end;
$link$;
revoke all on function vp_v2_private.link_trainer(uuid,text,text) from public, anon, authenticated;
grant execute on function vp_v2_private.link_trainer(uuid,text,text) to service_role;

create function public.vp_v2_link_trainer(p_admin uuid,p_email text,p_name text)
returns text language sql volatile security invoker set search_path = '' as $wrap$
  select vp_v2_private.link_trainer(p_admin,p_email,p_name);
$wrap$;
revoke all on function public.vp_v2_link_trainer(uuid,text,text) from public, anon, authenticated;
grant execute on function public.vp_v2_link_trainer(uuid,text,text) to service_role;

create function public.vp_v2_read(p_user uuid)
returns jsonb language sql stable security invoker set search_path = '' as $read$
  select jsonb_build_object(
    'actor', a.actor, 'revision', d.revision::text,
    'state', case when a.actor is not null then d.payload end
  )
  from vp_v2_private.document as d
  cross join (select vp_v2_private.actor_for(p_user) as actor) as a
  where d.singleton;
$read$;
revoke all on function public.vp_v2_read(uuid) from public, anon, authenticated;
grant execute on function public.vp_v2_read(uuid) to service_role;

create function public.vp_v2_compare_swap(p_user uuid, p_actor jsonb, p_revision bigint, p_state jsonb)
returns text language plpgsql volatile security invoker set search_path = '' as $cas$
declare
  actual_actor jsonb;
begin
  -- Empêche une révocation ou une réaffectation concurrente pendant l'écriture.
  if p_user is not null then
    perform 1 from vp_v2_private.accounts where user_id = p_user and active for share;
    if not found then return 'forbidden'; end if;
  end if;
  actual_actor := vp_v2_private.actor_for(p_user);
  if actual_actor is null or actual_actor is distinct from p_actor then
    return 'forbidden';
  end if;
  -- Deux auteurs ayant lu la même révision ne peuvent pas gagner tous les deux.
  update vp_v2_private.document
  set payload = p_state, revision = revision + 1
  where singleton and revision = p_revision;
  if found then return 'saved'; end if;
  return 'conflict';
end;
$cas$;
revoke all on function public.vp_v2_compare_swap(uuid,jsonb,bigint,jsonb) from public, anon, authenticated;
grant execute on function public.vp_v2_compare_swap(uuid,jsonb,bigint,jsonb) to service_role;

notify pgrst, 'reload schema';
commit;
