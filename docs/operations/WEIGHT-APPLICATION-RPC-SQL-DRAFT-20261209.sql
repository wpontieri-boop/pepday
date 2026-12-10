-- PEPDAY V3.0 -- SQL CANDIDATE ONLY. DO NOT APPLY TO SUPABASE TEST OR PROD.
-- This is NOT in supabase/migrations. Requires backup, isolated restore, review,
-- CLI-generated migration name, local Postgres concurrency QA and explicit TEST gate.
-- Based on read-only inspection of existing public.register_application in TEST
-- (uuid,uuid,uuid,uuid,uuid,date,timestamptz) on 2026-12-09.
begin;

-- Existing users and old applications have no measured weight; retain null.
alter table public.applications
  add column if not exists weight_kg numeric(5,2) null;

-- Production-ready migration must inspect existing constraints before adding.
alter table public.applications
  add constraint applications_weight_kg_valid
  check (weight_kg is null or weight_kg between 1 and 500);

-- Separate function name is required: preserve old clients and replay semantics.
-- NOTE old RPC remains usable by old clients; strict mandatory weight is enforced
-- by the NEW client flow and NEW RPC, not globally until client compatibility ends.
create or replace function public.register_application_with_weight(
  p_operation_id uuid,
  p_expected_user uuid,
  p_routine_id uuid,
  p_routine_version_id uuid,
  p_vial_id uuid,
  p_scheduled_date date,
  p_applied_at timestamptz,
  p_weight_kg numeric
) returns jsonb
language plpgsql
security definer
set search_path=''
as $function$
declare
  u uuid:=auth.uid();
  result jsonb;
  applied public.applications;
  replayed boolean;
begin
  if u is null or p_expected_user is distinct from u then
    raise exception 'Conta alterada durante a operação' using errcode='42501';
  end if;
  if p_operation_id is null or p_weight_kg is null or p_weight_kg<1 or p_weight_kg>500
      or p_weight_kg <> round(p_weight_kg,2) then
    raise exception 'Peso novo obrigatório em kg';
  end if;
  -- Underlying function checks entitlement, session, schedule, stock, owner,
  -- original operation identity and same-vial serializable balance changes.
  -- Wrapper runs in the SAME database transaction, so its exceptions roll back
  -- the original application and vial movement atomically.
  result:=public.register_application(
    p_operation_id,p_expected_user,p_routine_id,p_routine_version_id,
    p_vial_id,p_scheduled_date,p_applied_at
  );
  replayed:=coalesce((result->>'replay')::boolean,false);

  select * into applied from public.applications
   where user_id=u and operation_id=p_operation_id
     and id=(result->'application'->>'id')::uuid
   for update;
  if not found then
    raise exception 'Aplicação não confirmada';
  end if;

  if applied.weight_kg is null then
    -- Never convert an earlier legacy application into a fake measurement.
    if replayed then
      raise exception 'Reenvio antigo sem peso confirmado';
    end if;
    update public.applications set weight_kg=p_weight_kg
     where user_id=u and id=applied.id and operation_id=p_operation_id
     returning * into applied;
  elsif applied.weight_kg is distinct from p_weight_kg then
    raise exception 'UUID de operação reutilizado com peso diferente';
  end if;

  return jsonb_set(result,'{application}',to_jsonb(applied),true);
end
$function$;

revoke all on function public.register_application_with_weight(
  uuid,uuid,uuid,uuid,uuid,date,timestamptz,numeric
) from public,anon,authenticated;

grant execute on function public.register_application_with_weight(
  uuid,uuid,uuid,uuid,uuid,date,timestamptz,numeric
) to authenticated;

commit;

-- Required before promotion:
-- 1. Rehearse on isolated Postgres 17 and validate RLS/auth.uid; test 2 sessions
--    racing with same operation_id but different weights, failed RPC rollback,
--    outbox offline retries, undo/replay and legacy application with null.
-- 2. Review existing pg_constraint name and owner, real DB diff, backup/restore.
-- 3. Update consent version, privacy policy and export/delete QA.
-- 4. Run npm test and npm run build:test, then TEST sign-off, no PROD changes.
