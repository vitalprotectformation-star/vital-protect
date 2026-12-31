-- Extension atomique du format du document privé. Aucun changement de ligne,
-- de droit ou de fonction. Les quatre collections d’origine restent requises.
begin;
set local lock_timeout = '4s';
alter table vp_v2_private.document
  drop constraint document_payload_check,
  add constraint document_payload_sessions_check check (
    jsonb_typeof(payload) = 'object'
    and payload ?& array['trainers', 'stages', 'registrations', 'requests']
    and payload - array['trainers', 'stages', 'registrations', 'requests', 'sessions'] = '{}'::jsonb
    and jsonb_typeof(payload -> 'trainers') = 'array'
    and jsonb_typeof(payload -> 'stages') = 'array'
    and jsonb_typeof(payload -> 'registrations') = 'array'
    and jsonb_typeof(payload -> 'requests') = 'array'
    and (not (payload ? 'sessions') or jsonb_typeof(payload -> 'sessions') = 'array')
  );
commit;
