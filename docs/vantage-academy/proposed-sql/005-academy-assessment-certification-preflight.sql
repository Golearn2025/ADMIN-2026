-- Read-only preflight for 005. Target: VL NEW (ruskhucrvjvuuzwlboqn)

-- Expected: every existing object present, every new object absent.
select t, to_regclass('public.' || t) is not null as present from unnest(array[
  'academy_course_versions','academy_modules','academy_lessons','academy_enrolments','academy_lesson_progress','academy_audit',
  'academy_attempts','academy_certificates','academy_badge_awards','academy_lessons_content_id_uidx']) t;

-- Expected: 2 (migration 004 is applied).
select count(*) from information_schema.columns
where table_schema = 'public' and table_name = 'academy_lessons' and column_name in ('media_focal_x','media_focal_y');

-- Expected: 2.
select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('academy_version_is_frozen','academy_forbid_truncate');

-- Expected: 0 rows.
select proname from pg_proc where pronamespace = 'public'::regnamespace and proname in
  ('academy_apply_import','academy_protect_results','academy_check_badge','academy_submit_attempt','academy_start_attempt',
   'academy_answer_attempt','academy_issue_certificate','academy_change_certificate');

-- Expected: 0 rows. Duplicates would block the unique index.
select course_version_id, content #>> '{meta,contentId}' as content_id, count(*)
from public.academy_lessons where content #>> '{meta,contentId}' is not null
group by 1, 2 having count(*) > 1;

-- Expected: 0 rows.
select course_version_id, content->>'storedTemplate', count(*) from public.academy_lessons
where content->>'storedTemplate' in ('final_assessment','certificate_presentation') group by 1, 2 having count(*) > 1;

-- Record these counts and compare them after applying.
select (select count(*) from public.academy_lessons) as lessons,
       (select count(*) from public.academy_enrolments) as enrolments,
       (select count(*) from public.academy_lesson_progress) as progress,
       (select count(*) from public.academy_audit) as audit;
