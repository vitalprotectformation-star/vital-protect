-- Extension additive du pilote. Ne modifie ni les objets de la V1 ni auth.users.
-- Le serveur est le seul appelant. La fiche et le lien Auth sont validés dans
-- la même transaction, y compris si plusieurs connexions arrivent ensemble.
begin;
create function vp_v2_private.provision(p_user uuid, p_revision bigint, p_state jsonb, p_request uuid)
returns text language plpgsql volatile security definer set search_path = '' as $body$
declare
  approving boolean := p_request is not null;
  previous jsonb;
  doc jsonb;
  rev bigint;
  item jsonb;
  pos integer;
  profile jsonb;
  tpos integer;
  trainer uuid;
  target uuid;
  existing uuid;
  address text;
  confirmed boolean;
  stamp text := to_char(clock_timestamp() at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
  logs jsonb;
begin
  if approving then
    perform 1 from vp_v2_private.accounts
      where user_id=p_user and access_role='admin' and active for share;
    if not found then return 'forbidden'; end if;
  else
    if p_user is null or p_state is not null or p_revision is not null then return 'unavailable'; end if;
    select lower(u.email) into address from auth.users u
      where u.id=p_user and u.email_confirmed_at is not null and u.deleted_at is null
      and not coalesce(u.is_anonymous,false) and (u.banned_until is null or u.banned_until<=now());
    if not found or address is null then return 'unavailable'; end if;
  end if;

  select payload,revision into strict previous,rev from vp_v2_private.document where singleton for update;
  if approving then
    if p_revision is distinct from rev then return 'conflict'; end if;
    doc := p_state;
    select lower(q->>'email') into strict address from jsonb_array_elements(previous->'requests') q
      where q->>'id'=p_request::text and q->>'type'='training'
        and coalesce(q->>'accountStatus','waiting')='waiting';
  else
    doc := previous;
  end if;
  -- L'adresse du dossier d'origine fait foi, jamais le contact de l'annuaire.
  select q,(n-1)::integer into strict item,pos
    from jsonb_array_elements(doc->'requests') with ordinality as a(q,n)
    where lower(q->>'email')=address and q->>'type'='training'
      and q->>'accountStatus'='waiting' and q->>'decision'='accepted' and q->>'status'='processed';
  if approving and (item->>'id') is distinct from p_request::text then return 'unavailable'; end if;
  trainer := (item->>'trainerId')::uuid;
  select t,(n-1)::integer into strict profile,tpos
    from jsonb_array_elements(doc->'trainers') with ordinality as a(t,n) where t->>'id'=trainer::text;
  if not (profile @> '{"pendingActivation":true,"visible":false,"qualifications":{}}')
    or profile->'qualifications'<>'{}'::jsonb or coalesce(profile->>'email','')<>''
    or exists (select 1 from vp_v2_private.accounts where trainer_id=trainer)
    or exists (select 1 from jsonb_array_elements(doc->'stages') s where s->>'trainerId'=trainer::text)
    then return 'unavailable'; end if;

  begin
    select u.id,u.email_confirmed_at is not null into strict target,confirmed
      from auth.users u where lower(u.email)=address and u.deleted_at is null;
  exception when no_data_found then
    target:=null;
  end;
  if target is not null and not exists (
    select 1 from auth.users u where u.id=target and lower(u.email)=address
    and u.deleted_at is null and not coalesce(u.is_anonymous,false)
    and (u.banned_until is null or u.banned_until<=now())
  ) then return 'unavailable'; end if;
  if target is not null and exists (
    select 1 from vp_v2_private.accounts where user_id=target and (access_role<>'trainer' or not active)
  ) then return 'unavailable'; end if;
  if not approving and (target is distinct from p_user or confirmed is not true) then return 'unavailable'; end if;

  if confirmed is true then
    select trainer_id into existing from vp_v2_private.accounts
      where user_id=target and active and access_role='trainer' for share;
    if found then
      if not approving or not exists (select 1 from jsonb_array_elements(previous->'trainers') t
        where t->>'id'=existing::text and t->>'pendingActivation' is distinct from 'true')
        then return 'unavailable'; end if;
      doc := doc #- array['trainers',tpos::text];
      trainer := existing;
    else
      insert into vp_v2_private.accounts(user_id,access_role,trainer_id)
        values(target,'trainer',trainer) on conflict do nothing;
      if not found then return 'unavailable'; end if;
      doc := jsonb_set(doc,array['trainers',tpos::text],profile-'pendingActivation');
    end if;
    logs := coalesce(item->'history','[]'::jsonb);
    if jsonb_array_length(logs)>=50 then logs:=logs-0; end if;
    item := (item-array['inviteHash','inviteExpiresAt','inviteAttemptAt']) || jsonb_build_object(
      'accountStatus','linked','trainerId',trainer,'updatedAt',stamp,
      'history',logs||jsonb_build_array(jsonb_build_object('at',stamp,'label','Compte formateur rattaché')));
    doc := jsonb_set(doc,array['requests',pos::text],item);
  elsif coalesce(item->>'inviteHash','') !~ '^[a-f0-9]{64}$'
    or coalesce((item->>'inviteExpiresAt')::timestamptz<=now(),true) then
    return 'unavailable';
  end if;
  update vp_v2_private.document set payload=doc,revision=revision+1 where singleton;
  return case when approving then 'saved' else 'linked' end;
exception when no_data_found or too_many_rows then return 'unavailable';
end;
$body$;
revoke all on function vp_v2_private.provision(uuid,bigint,jsonb,uuid) from public,anon,authenticated;
grant execute on function vp_v2_private.provision(uuid,bigint,jsonb,uuid) to service_role;

create function public.vp_v2_accept_trainer(p_admin uuid,p_revision bigint,p_state jsonb,p_request uuid)
returns text language sql volatile security invoker set search_path='' as $wrap$
  select case when p_request is null then 'unavailable' else
    vp_v2_private.provision(p_admin,p_revision,p_state,p_request) end;
$wrap$;
revoke all on function public.vp_v2_accept_trainer(uuid,bigint,jsonb,uuid) from public,anon,authenticated;
grant execute on function public.vp_v2_accept_trainer(uuid,bigint,jsonb,uuid) to service_role;

create function public.vp_v2_activate_trainer(p_user uuid)
returns text language sql volatile security invoker set search_path='' as $wrap$
  select vp_v2_private.provision(p_user,null,null,null);
$wrap$;
revoke all on function public.vp_v2_activate_trainer(uuid) from public,anon,authenticated;
grant execute on function public.vp_v2_activate_trainer(uuid) to service_role;

-- Réserver brièvement une tentative avant l'appel Auth. Un compte existant,
-- même non confirmé, ne doit jamais recevoir une nouvelle inscription.
create function vp_v2_private.signup_status(p_hash text,p_email text)
returns text language plpgsql volatile security definer set search_path='' as $body$
declare
  doc jsonb;
  item jsonb;
  pos integer;
begin
  if p_hash is null or p_hash !~ '^[a-f0-9]{64}$' or p_email is null then return 'invalid'; end if;
  select payload into strict doc from vp_v2_private.document where singleton for update;
  select q,(n-1)::integer into strict item,pos
    from jsonb_array_elements(doc->'requests') with ordinality as a(q,n)
    where q->>'inviteHash'=p_hash and q->>'accountStatus'='waiting'
    and q->>'type'='training' and q->>'decision'='accepted' and q->>'status'='processed'
    and lower(q->>'email')=lower(btrim(p_email)) and (q->>'inviteExpiresAt')::timestamptz>now()
    and exists(select 1 from jsonb_array_elements(doc->'trainers') t
       where t->>'id'=q->>'trainerId' and t->>'pendingActivation'='true');
  if exists(select 1 from auth.users u where lower(u.email)=lower(btrim(p_email)) and u.deleted_at is null)
    then return 'existing'; end if;
  if (item->>'inviteAttemptAt')::timestamptz>now()-interval '90 seconds' then return 'busy'; end if;
  update vp_v2_private.document set payload=jsonb_set(doc,array['requests',pos::text,'inviteAttemptAt'],to_jsonb(now())),
    revision=revision+1 where singleton;
  return 'new';
exception when no_data_found or too_many_rows then return 'invalid';
end;
$body$;
revoke all on function vp_v2_private.signup_status(text,text) from public,anon,authenticated;
grant execute on function vp_v2_private.signup_status(text,text) to service_role;
create function public.vp_v2_signup_status(p_hash text,p_email text)
returns text language sql volatile security invoker set search_path='' as $wrap$
  select vp_v2_private.signup_status(p_hash,p_email);
$wrap$;
revoke all on function public.vp_v2_signup_status(text,text) from public,anon,authenticated;
grant execute on function public.vp_v2_signup_status(text,text) to service_role;

notify pgrst, 'reload schema';
commit;
