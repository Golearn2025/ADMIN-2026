-- Read-only preflight for 005-academy-content-import.sql. Target: VL NEW (ruskhucrvjvuuzwlboqn).
-- Every row must have ok = true before applying.
with checks(name, ok, detail) as (
  select 'PostgreSQL 15 or later', current_setting('server_version_num')::int >= 150000, current_setting('server_version')
  union all
  select 'Migrations 001, 003 and 004 applied', count(*) = 3, count(*)::text
  from supabase_migrations.schema_migrations
  where name in ('academy_foundation_phase_2a_3', 'academy_atomic_draft_course', 'academy_media_library')
  union all
  select 'This migration is not applied', count(*) = 0, count(*)::text
  from supabase_migrations.schema_migrations where name = 'academy_content_import'
  union all
  select 'Exactly 13 Academy tables', count(*) = 13, count(*)::text
  from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and relname like 'academy\_%'
  union all
  select 'Expected constraints exist', count(*) = 2, string_agg(conname, ', ' order by conname)
  from pg_constraint where conrelid = 'public.academy_lessons'::regclass
    and conname in ('academy_lessons_template_check', 'academy_lessons_image_media_check')
  union all
  select 'No name collisions', count(*) = 0, count(*)::text from (
    select relname::text from pg_class where relnamespace = 'public'::regnamespace
      and relname in ('academy_lessons_content_id_uidx', 'academy_lessons_programme_uidx')
    union all
    select proname::text from pg_proc where pronamespace = 'public'::regnamespace and proname in (
      'academy_content_schema_version', 'academy_guard_draft_content', 'academy_assert_question_bank',
      'academy_check_question_bank', 'academy_publication_blockers', 'academy_enforce_publication',
      'academy_assert_admin', 'academy_write_draft', 'academy_save_draft', 'academy_apply_import')
    union all
    select conname::text from pg_constraint where conname = 'academy_lessons_content_check'
  ) x
  union all
  select 'No legacy programme lessons', count(*) = 0, count(*)::text from public.academy_lessons
  where content ?| array['storedTemplate', 'assessment', 'certificate', 'questionRefs']
  union all
  select 'Existing lessons satisfy the new rules', count(*) = 0, count(*)::text from public.academy_lessons
  where jsonb_typeof(content) <> 'object'
     or (content #> '{meta,contentId}' is not null
         and (jsonb_typeof(content #> '{meta,contentId}') <> 'string'
              or (content #>> '{meta,contentId}') !~ '^[A-Za-z0-9][A-Za-z0-9._-]{1,99}$'))
  union all
  select 'No duplicate content IDs', count(*) = 0, count(*)::text from (
    select 1 from public.academy_lessons where content #>> '{meta,contentId}' is not null
    group by organization_id, course_version_id, content #>> '{meta,contentId}' having count(*) > 1) d
  union all
  select 'No published versions', count(*) = 0, count(*)::text from public.academy_course_versions where status <> 'draft'
  union all
  select 'Foundation draft exists with 12 modules', count(*) = 12, count(*)::text
  from public.academy_courses c
  join public.academy_course_versions v on v.id = c.current_draft_version_id and v.status = 'draft'
  join public.academy_modules m on m.course_version_id = v.id
  where c.code = 'VL-CF-001'
  union all
  select 'Foundation cover photograph exists', count(*) = 1, count(*)::text
  from public.academy_courses c
  join public.academy_course_versions v on v.id = c.current_draft_version_id
  join public.academy_media m on m.id = v.cover_media_id and m.organization_id = c.organization_id
  where c.code = 'VL-CF-001'
  union all
  select 'An authorised administrator exists', count(*) > 0, count(*)::text
  from public.organization_members m join public.academy_courses c on c.code = 'VL-CF-001'
  where (m.organization_id = c.organization_id and m.role in ('root', 'owner', 'admin')) or m.role = 'root'
  union all
  select 'service_role has the needed privileges',
    has_table_privilege('service_role', 'public.organization_members', 'SELECT')
    and has_table_privilege('service_role', 'public.academy_command_idempotency', 'INSERT')
    and has_table_privilege('service_role', 'public.academy_audit', 'INSERT')
    and has_table_privilege('service_role', 'public.academy_lessons', 'UPDATE')
    and has_table_privilege('service_role', 'public.academy_course_versions', 'UPDATE'), ''
  union all
  select 'Clients have no access to Academy tables', count(*) = 0, count(*)::text
  from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and relname like 'academy\_%'
    and (not relrowsecurity or has_table_privilege('anon', oid, 'SELECT') or has_table_privilege('authenticated', oid, 'SELECT'))
  union all
  select 'No other domain depends on Academy tables', count(*) = 0, count(*)::text
  from pg_constraint k join pg_class s on s.oid = k.conrelid join pg_class t on t.oid = k.confrelid
  where k.contype = 'f' and t.relname like 'academy\_%' and s.relname not like 'academy\_%'
  union all
  select 'No other function uses Academy content tables', count(*) = 0, coalesce(string_agg(proname, ', '), '')
  from pg_proc where pronamespace = 'public'::regnamespace and proname not like 'academy\_%'
    and prosrc ~ 'academy_(lessons|modules|course_versions|command_idempotency)'
  union all
  select 'No long-running locks on Academy content', count(*) = 0, count(*)::text
  from pg_locks l join pg_stat_activity a on a.pid = l.pid
  where l.relation in ('public.academy_lessons'::regclass, 'public.academy_modules'::regclass, 'public.academy_course_versions'::regclass)
    and a.pid <> pg_backend_pid() and a.xact_start < now() - interval '5 seconds'
)
select name, ok, detail from checks;
