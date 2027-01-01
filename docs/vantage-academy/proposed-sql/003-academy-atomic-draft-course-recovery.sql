-- PROPOSED NON-DESTRUCTIVE RECOVERY ONLY. Do not execute without owner approval.
-- Default recovery after a failed or unwanted apply:
-- 1. Stop Academy writes.
-- 2. Revoke execute so the server cannot call the new RPC.
-- 3. Keep foundation tables, any draft rows, audit and idempotency history.
-- Do not drop academy_courses, versions, modules, lessons, audit or enrolments.
-- Do not ALTER existing production tables.
-- Destructive drop of the incremental objects is allowed only if
-- academy_command_idempotency is empty and no course was created by the RPC.

begin;

revoke execute on function public.academy_create_draft_course(
  uuid, uuid, text, text, text, text, uuid, text, text, integer, boolean, text, jsonb
) from service_role;

commit;

-- Optional destructive reverse, later and only if the incremental apply created
-- no course and the idempotency table is empty:
--
-- begin;
-- drop function if exists public.academy_create_draft_course(
--   uuid, uuid, text, text, text, text, uuid, text, text, integer, boolean, text, jsonb
-- );
-- drop trigger if exists academy_command_idempotency_append_only
--   on public.academy_command_idempotency;
-- drop trigger if exists academy_command_idempotency_no_truncate
--   on public.academy_command_idempotency;
-- drop policy if exists academy_command_idempotency_deny_client
--   on public.academy_command_idempotency;
-- drop table if exists public.academy_command_idempotency;
-- commit;
