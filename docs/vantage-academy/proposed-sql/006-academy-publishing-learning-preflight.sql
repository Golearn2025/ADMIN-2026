-- Read-only preflight for 006-academy-publishing-learning.sql. Target: VL NEW (ruskhucrvjvuuzwlboqn).
-- Every row must have ok = true before applying. Rows marked "info" only report counts.
with checks(name, ok, detail) as (
  select 'PostgreSQL 15 or later', current_setting('server_version_num')::int >= 150000, current_setting('server_version')
  union all
  select 'Migrations 001, 003, 004 and 005 applied', count(*) = 4, count(*)::text
  from supabase_migrations.schema_migrations
  where name in ('academy_foundation_phase_2a_3', 'academy_atomic_draft_course', 'academy_media_library', 'academy_content_import')
  union all
  select 'This migration is not applied', count(*) = 0, count(*)::text
  from supabase_migrations.schema_migrations where name = 'academy_publishing_learning'
  union all
  select 'Exactly 13 Academy tables', count(*) = 13, count(*)::text
  from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and relname like 'academy\_%'
  union all
  select 'Reused functions exist', bool_and(to_regprocedure(f) is not null), count(*)::text from unnest(array[
    'public.academy_content_schema_version()', 'public.academy_assert_admin(uuid,uuid)',
    'public.academy_write_draft(uuid,uuid,uuid,jsonb,boolean)', 'public.academy_publication_blockers(uuid,uuid)',
    'public.academy_lock_enrolment_identities(uuid,uuid)', 'public.academy_assert_question_bank(uuid)']) f
  union all
  select 'No name collisions', count(*) = 0, coalesce(string_agg(n, ', '), '') from (
    select relname::text n from pg_class where relnamespace = 'public'::regnamespace and relname in ('academy_versions_one_draft_uidx', 'academy_versions_one_published_uidx', 'academy_enrolments_version_idx', 'academy_audit_object_idx')
    union all select proname::text from pg_proc where pronamespace = 'public'::regnamespace and proname in ('academy_lifecycle_schema_version', 'academy_lifecycle_schema_version', 'academy_json_list', 'academy_int_between', 'academy_text_filled', 'academy_lesson_questions', 'academy_lesson_complete', 'academy_command_active', 'academy_guard_lifecycle', 'academy_guard_archived_draft', 'academy_guard_learning', 'academy_lock_course', 'academy_log', 'academy_publish_version', 'academy_create_version_draft', 'academy_archive_course', 'academy_enrol', 'academy_withdraw_enrolment', 'academy_record_progress')
    union all select tgname::text from pg_trigger where tgname in ('academy_courses_lifecycle', 'academy_course_versions_lifecycle', 'academy_course_versions_archived', 'academy_modules_lifecycle', 'academy_lessons_lifecycle', 'academy_enrolments_command', 'academy_progress_command')
    union all select attname::text from pg_attribute where attrelid = 'public.academy_lesson_progress'::regclass and attname = 'answers' and not attisdropped
  ) x
  union all
  select 'Driver identity columns exist', count(*) = 5, string_agg(column_name || ':' || udt_name, ', ' order by column_name)
  from information_schema.columns where table_schema = 'public' and table_name = 'drivers'
    and (column_name, udt_name) in (('id','uuid'), ('organization_id','uuid'), ('auth_user_id','uuid'), ('status','text'), ('deleted_at','timestamptz'))
  union all
  select 'One driver per sign-in identity', count(*) = 0, count(*)::text from (
    select auth_user_id from public.drivers where auth_user_id is not null and deleted_at is null group by 1 having count(*) > 1) d
  union all
  select 'No published or archived courses', count(*) = 0, count(*)::text from (
    select id from public.academy_course_versions where status <> 'draft'
    union all select id from public.academy_courses where status <> 'draft') x
  union all
  select 'At most one draft per course', count(*) = 0, count(*)::text from (
    select course_id from public.academy_course_versions where status = 'draft' group by 1 having count(*) > 1) d
  union all
  select 'No enrolments or progress yet', (select count(*) from public.academy_enrolments) + (select count(*) from public.academy_lesson_progress) = 0,
    (select count(*) from public.academy_enrolments)::text
  union all
  select 'Existing lessons satisfy the structural checks', count(*) = 0, count(*)::text from public.academy_lessons l
  where char_length(btrim(l.title)) not between 2 and 120 or not case l.template
    when 'text' then btrim(coalesce(l.content ->> 'statement', '') || coalesce(l.content ->> 'body', '')) <> ''
    when 'image' then btrim(coalesce(l.content ->> 'statement', '') || coalesce(l.content ->> 'body', '')) <> ''
    when 'do_dont' then jsonb_array_length(case when jsonb_typeof(l.content #> '{comparison,doItems}') = 'array' then l.content #> '{comparison,doItems}' else '[]'::jsonb end) > 0 and jsonb_array_length(case when jsonb_typeof(l.content #> '{comparison,dontItems}') = 'array' then l.content #> '{comparison,dontItems}' else '[]'::jsonb end) > 0
    when 'interactive_scenario' then coalesce(jsonb_typeof(l.content -> 'practice'), '') = 'object'
    when 'knowledge_check' then jsonb_array_length(case when jsonb_typeof(l.content #> '{questionRefs}') = 'array' then l.content #> '{questionRefs}' else '[]'::jsonb end) > 0 or coalesce(jsonb_typeof(l.content -> 'practice'), '') = 'object'
    when 'conversation_simulation' then jsonb_array_length(case when jsonb_typeof(l.content #> '{conversation,turns}') = 'array' then l.content #> '{conversation,turns}' else '[]'::jsonb end) >= 2
    when 'interactive_checklist' then jsonb_array_length(case when jsonb_typeof(l.content #> '{checklist,items}') = 'array' then l.content #> '{checklist,items}' else '[]'::jsonb end) >= 2
    when 'process_timeline' then jsonb_array_length(case when jsonb_typeof(l.content #> '{timeline,steps}') = 'array' then l.content #> '{timeline,steps}' else '[]'::jsonb end) >= 2
    when 'rules_policy' then jsonb_array_length(case when jsonb_typeof(l.content #> '{policy,rules}') = 'array' then l.content #> '{policy,rules}' else '[]'::jsonb end) >= 1
    else true end
  union all
  select 'Answer IDs are unique within each knowledge check', count(*) = 0, count(*)::text from (
    select l.id from public.academy_lessons l
    join public.academy_lessons b on b.course_version_id = l.course_version_id and b.template = 'final_assessment'
    cross join lateral jsonb_array_elements_text(coalesce(l.content -> 'questionRefs', '[]'::jsonb)) r(id)
    join jsonb_array_elements(b.content #> '{assessment,questions}') q on q ->> 'id' = r.id
    cross join lateral jsonb_array_elements(q -> 'options') o
    group by l.id, o ->> 'id' having count(*) > 1) d
  union all
  select 'Exam and certificate settings are complete', count(*) = 0, count(*)::text from public.academy_lessons l
  where (l.template = 'final_assessment' and not (l.content #> '{assessment,config}' ?& array['questionCount','passMarkPercent','timeLimitMinutes','maxAttempts','retryDelayHours','criticalCount']))
     or (l.template = 'certificate_presentation' and not (l.content -> 'certificate' ?& array['programmeTitle','programmeVersion','validityMonths','signatoryTitle']))
  union all
  select 'Question bank entries are complete', count(*) = 0, count(*)::text
  from public.academy_lessons l, jsonb_array_elements(l.content #> '{assessment,questions}') q
  where l.template = 'final_assessment' and (coalesce(btrim(q ->> 'explanation'), '') = '' or coalesce(btrim(q ->> 'moduleKey'), '') = '' or coalesce(btrim(q ->> 'moduleTitle'), '') = '')
  union all
  select 'info: Foundation lessons / questions / review points', true,
    (select count(*) from public.academy_lessons l where l.course_version_id = c.current_draft_version_id) || ' / ' ||
    coalesce((select jsonb_array_length(l.content #> '{assessment,questions}') from public.academy_lessons l where l.course_version_id = c.current_draft_version_id and l.template = 'final_assessment'), 0) || ' / ' ||
    (select count(*) from public.academy_lessons l, jsonb_array_elements(coalesce(l.content #> '{meta,review}', '[]'::jsonb)) r where l.course_version_id = c.current_draft_version_id)
  from public.academy_courses c where c.code = 'VL-CF-001'
  union all
  select 'info: current publication blockers', true, array_to_string(public.academy_publication_blockers(c.organization_id, c.current_draft_version_id), '; ')
  from public.academy_courses c where c.code = 'VL-CF-001' and c.current_draft_version_id is not null
  union all
  select 'info: drivers with / without sign-in', true, count(d.auth_user_id) || ' / ' || count(*) filter (where d.auth_user_id is null)
  from public.drivers d join public.academy_courses c on c.organization_id = d.organization_id and c.code = 'VL-CF-001' where d.deleted_at is null
  union all
  select 'An authorised administrator exists', count(*) > 0, count(*)::text
  from public.organization_members m join public.academy_courses c on c.code = 'VL-CF-001'
  where (m.organization_id = c.organization_id and m.role in ('root', 'owner', 'admin')) or m.role = 'root'
  union all
  select 'service_role has the needed privileges',
    has_table_privilege('service_role', 'public.organization_members', 'SELECT')
    and has_table_privilege('service_role', 'public.drivers', 'SELECT')
    and has_table_privilege('service_role', 'public.academy_audit', 'INSERT')
    and has_table_privilege('service_role', 'public.academy_courses', 'UPDATE')
    and has_table_privilege('service_role', 'public.academy_course_versions', 'INSERT,UPDATE')
    and has_table_privilege('service_role', 'public.academy_enrolments', 'INSERT,UPDATE')
    and has_table_privilege('service_role', 'public.academy_lesson_progress', 'INSERT,UPDATE'), ''
  union all
  select 'Clients have no access to Academy tables', count(*) = 0, count(*)::text
  from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and relname like 'academy\_%'
    and (not relrowsecurity or has_table_privilege('anon', oid, 'SELECT') or has_table_privilege('authenticated', oid, 'SELECT'))
  union all
  select 'No other domain depends on Academy tables', count(*) = 0, count(*)::text
  from pg_constraint k join pg_class s on s.oid = k.conrelid join pg_class t on t.oid = k.confrelid
  where k.contype = 'f' and t.relname like 'academy\_%' and s.relname not like 'academy\_%'
  union all
  select 'No other function uses Academy tables', count(*) = 0, coalesce(string_agg(proname, ', '), '')
  from pg_proc where pronamespace = 'public'::regnamespace and proname not like 'academy\_%'
    and prosrc ~ 'academy_(courses|lessons|modules|course_versions|enrolments|lesson_progress|audit)'
  union all
  select 'No long-running locks on Academy tables', count(*) = 0, count(*)::text
  from pg_locks l join pg_stat_activity a on a.pid = l.pid
  where l.relation in ('public.academy_courses'::regclass, 'public.academy_course_versions'::regclass, 'public.academy_enrolments'::regclass, 'public.academy_lesson_progress'::regclass)
    and a.pid <> pg_backend_pid() and a.xact_start < now() - interval '5 seconds'
)
select name, ok, detail from checks;
