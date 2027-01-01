-- PROPOSED PRE-MIGRATION VERIFICATION ONLY. Read-only. Do not execute as a migration.
-- Target after approval: VL NEW (ruskhucrvjvuuzwlboqn)
-- Abort the later approved apply if any check below fails.
-- This file does not create the Foundation course.

-- 1. Foundation migration must already be applied. Do not re-apply it.
select version, name
from supabase_migrations.schema_migrations
where version = '20270101132426'
   or name = 'academy_foundation_phase_2a_3'
   or name ilike '%academy_atomic_draft_course%'
order by version;

select max(version) as latest_version, count(*) as migration_count
from supabase_migrations.schema_migrations;

-- 2. Foundation objects required by the incremental RPC must exist.
select c.relname, c.relrowsecurity as rls
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relkind = 'r'
  and c.relname in (
    'academy_media',
    'academy_courses',
    'academy_course_versions',
    'academy_modules',
    'academy_lessons',
    'academy_audit',
    'organizations',
    'organization_members'
  )
order by 1;

select p.proname
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in (
    'academy_forbid_truncate',
    'academy_protect_audit',
    'academy_protect_course_row',
    'academy_prevent_published_mutation',
    'academy_link_learner_to_driver'
  )
order by 1;

-- 3. Incremental objects must still be absent.
select p.proname
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname = 'academy_create_draft_course';

select c.relname
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname = 'academy_command_idempotency';

-- 4. Aggregate Academy counts only. No course payload and no personal data.
select
  (select count(*) from public.academy_courses) as courses,
  (select count(*) from public.academy_course_versions) as versions,
  (select count(*) from public.academy_modules) as modules,
  (select count(*) from public.academy_lessons) as lessons,
  (select count(*) from public.academy_enrolments) as enrolments,
  (select count(*) from public.academy_audit) as audit_rows;

-- 5. Existing production tables Academy must not alter.
select c.relname
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relkind = 'r'
  and c.relname in ('organizations', 'organization_members', 'drivers', 'vehicles')
order by 1;

-- 6. Current Academy function grants. Client roles must remain without execute.
select routine_name, grantee, privilege_type
from information_schema.routine_privileges
where routine_schema = 'public'
  and routine_name like 'academy_%'
order by 1, 2;
