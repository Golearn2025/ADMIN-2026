-- PROPOSED POST-MIGRATION VALIDATION ONLY. Read-only.
-- Run only after an approved apply. Do not treat as an applied migration.
-- This file does not create the Foundation course.

select p.proname,
       p.prosecdef as security_definer,
       p.proconfig,
       pg_get_function_identity_arguments(p.oid) as args
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname = 'academy_create_draft_course';

select routine_name, grantee, privilege_type
from information_schema.routine_privileges
where routine_schema = 'public'
  and routine_name = 'academy_create_draft_course'
order by 2, 3;

select c.relname, c.relrowsecurity as rls, c.relacl::text as acl
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname = 'academy_command_idempotency';

select grantee, privilege_type
from information_schema.role_table_grants
where table_schema = 'public'
  and table_name = 'academy_command_idempotency'
order by 1, 2;

select pol.polname, pol.polroles::regrole[] as roles
from pg_policy pol
join pg_class cls on cls.oid = pol.polrelid
where cls.relname = 'academy_command_idempotency';

select tgname, tgenabled
from pg_trigger
where not tgisinternal
  and tgrelid = 'public.academy_command_idempotency'::regclass
order by 1;

-- Foundation objects and history must remain.
select version, name
from supabase_migrations.schema_migrations
where version = '20270101132426'
   or name = 'academy_foundation_phase_2a_3';

select
  (select count(*) from public.academy_courses) as courses,
  (select count(*) from public.academy_course_versions) as versions,
  (select count(*) from public.academy_modules) as modules,
  (select count(*) from public.academy_lessons) as lessons,
  (select count(*) from public.academy_command_idempotency) as idempotency_rows;

-- Existing production tables must still exist.
select c.relname, c.relrowsecurity as rls
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relkind = 'r'
  and c.relname in ('organizations', 'organization_members', 'drivers')
order by 1;
