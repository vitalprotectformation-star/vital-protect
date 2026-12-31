-- Vital Protect V2, version 001. Projet Supabase dédié, vierge uniquement.
-- Exécution manuelle unique par son propriétaire, avant tout compte Auth.
begin;

do $guard$
begin
  if exists (
    select 1 from pg_catalog.pg_class c
    where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'f', 'v', 'm')
  ) or exists (select 1 from auth.users)
    or to_regnamespace('vp_v2_private') is not null then
    raise exception 'Installation refusée. Le projet V2 doit être vierge.';
  end if;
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
  user_id uuid primary key references auth.users(id) on delete cascade,
  access_role text not null check (access_role in ('admin','trainer')),
  trainer_id uuid unique,
  active boolean not null default true,
  check ((access_role = 'trainer') = (trainer_id is not null))
);

alter table vp_v2_private.document enable row level security;
alter table vp_v2_private.accounts enable row level security;
revoke all on all tables in schema vp_v2_private from public, anon, authenticated, service_role;

-- Fonction réservée au propriétaire SQL. Aucune inscription publique ne
-- donne un rôle. Le profil initial est caché, sans contact ni habilitation.
create function vp_v2_private.provision(p_user uuid, p_role text, p_name text default null)
returns uuid language plpgsql security invoker set search_path = '' as $provision$
declare
  trainer uuid;
  profile jsonb;
begin
  if p_role is null or p_role not in ('admin','trainer') then
    raise exception 'Rôle inconnu.';
  end if;
  if not exists (select 1 from auth.users where id = p_user and email_confirmed_at is not null) then
    raise exception 'Compte Auth absent ou adresse non confirmée.';
  end if;
  if p_role = 'trainer' then
    if p_name is null or char_length(btrim(p_name)) not between 2 and 100 then
      raise exception 'Précisez le nom public du formateur.';
    end if;
    trainer := gen_random_uuid();
    profile := jsonb_build_object(
      'id', trainer, 'name', btrim(p_name), 'city', '', 'zip', '',
      'lat', null, 'lng', null, 'email', '', 'phone', '', 'bio', '', 'photo', '',
      'visible', false, 'qualifications', '{}'::jsonb
    );
  end if;
  insert into vp_v2_private.accounts(user_id, access_role, trainer_id)
  values (p_user, p_role, trainer);
  if trainer is not null then
    update vp_v2_private.document
    set payload = jsonb_set(payload, '{trainers}', (payload -> 'trainers') || jsonb_build_array(profile)),
        revision = revision + 1
    where singleton;
    if not found then raise exception 'Document absent.'; end if;
  end if;
  return trainer;
end;
$provision$;
revoke all on function vp_v2_private.provision(uuid,text,text) from public, anon, authenticated, service_role;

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

-- Seules ces deux RPC sont appelées par le serveur. Même une session Auth
-- valide ne doit pas pouvoir les appeler directement avec son jeton.
create function public.vp_v2_read(p_user uuid)
returns jsonb language sql stable security definer set search_path = '' as $read$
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
returns text language plpgsql volatile security definer set search_path = '' as $cas$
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
