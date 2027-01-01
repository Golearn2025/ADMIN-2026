-- Read-only validation after applying 005.

-- Expected: 3 rows, all true.
select relname, relrowsecurity from pg_class where relnamespace = 'public'::regnamespace
and relname in ('academy_attempts','academy_certificates','academy_badge_awards');

-- Expected: 3.
select count(*) from pg_policies where schemaname = 'public'
and tablename in ('academy_attempts','academy_certificates','academy_badge_awards') and policyname like '%_deny_client';

-- Expected: all false.
select t, r, has_table_privilege(r, 'public.' || t, 'select,insert,update,delete') as allowed
from unnest(array['academy_attempts','academy_certificates','academy_badge_awards']) t, unnest(array['anon','authenticated']) r;

-- Expected: all false.
select t, has_table_privilege('service_role', 'public.' || t, 'update,delete,truncate') from unnest(array['academy_attempts','academy_certificates','academy_badge_awards']) t
union all select t, has_table_privilege('service_role', 'public.' || t, 'insert') from unnest(array['academy_attempts','academy_certificates']) t;

-- Expected: 8 rows, client access false, server access true.
select proname, prosecdef, has_function_privilege('anon', oid, 'execute') or has_function_privilege('authenticated', oid, 'execute') as client,
       has_function_privilege('service_role', oid, 'execute') as server
from pg_proc where pronamespace = 'public'::regnamespace and proname in
  ('academy_apply_import','academy_protect_results','academy_check_badge','academy_submit_attempt','academy_start_attempt',
   'academy_answer_attempt','academy_issue_certificate','academy_change_certificate');

-- Expected: 7.
select count(*) from pg_trigger where not tgisinternal and tgrelid in
  ('public.academy_attempts'::regclass,'public.academy_certificates'::regclass,'public.academy_badge_awards'::regclass);

-- Expected: not null.
select to_regclass('public.academy_lessons_content_id_uidx');

-- Expected immediately after applying: 0, 0, 0.
select (select count(*) from public.academy_attempts), (select count(*) from public.academy_certificates), (select count(*) from public.academy_badge_awards);

-- Expected: same as preflight.
select (select count(*) from public.academy_lessons) as lessons,
       (select count(*) from public.academy_enrolments) as enrolments,
       (select count(*) from public.academy_lesson_progress) as progress,
       (select count(*) from public.academy_audit) as audit;
