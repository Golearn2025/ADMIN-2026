-- Recovery for 005. PROPOSED ONLY. Course content, enrolments, progress and audit are never touched.

-- Option A (any time): switch the feature off and keep every record.
-- begin;
-- revoke execute on function public.academy_apply_import(uuid, uuid, uuid, jsonb, jsonb, jsonb) from service_role;
-- revoke execute on function public.academy_start_attempt(uuid, uuid, jsonb) from service_role;
-- revoke execute on function public.academy_answer_attempt(uuid, uuid, uuid, text, text, boolean) from service_role;
-- revoke execute on function public.academy_submit_attempt(uuid, uuid, uuid) from service_role;
-- revoke execute on function public.academy_issue_certificate(uuid, uuid, uuid, text, text) from service_role;
-- revoke execute on function public.academy_change_certificate(uuid, uuid, uuid, text, text, text) from service_role;
-- revoke insert on table public.academy_badge_awards from service_role;
-- commit;

-- Option B: full removal, refused once any result exists.
begin;
set local lock_timeout = '5s';
lock table public.academy_attempts, public.academy_certificates, public.academy_badge_awards in access exclusive mode;
do $$
begin
  if exists (select 1 from public.academy_attempts) or exists (select 1 from public.academy_certificates)
     or exists (select 1 from public.academy_badge_awards) then
    raise exception 'Academy results exist. Use option A to preserve them.';
  end if;
end $$;

drop function public.academy_apply_import(uuid, uuid, uuid, jsonb, jsonb, jsonb);
drop function public.academy_start_attempt(uuid, uuid, jsonb);
drop function public.academy_answer_attempt(uuid, uuid, uuid, text, text, boolean);
drop function public.academy_submit_attempt(uuid, uuid, uuid);
drop function public.academy_issue_certificate(uuid, uuid, uuid, text, text);
drop function public.academy_change_certificate(uuid, uuid, uuid, text, text, text);
drop table public.academy_badge_awards;
drop table public.academy_certificates;
drop table public.academy_attempts;
drop function public.academy_protect_results();
drop function public.academy_check_badge();
drop index public.academy_lessons_content_id_uidx;
commit;
