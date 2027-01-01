-- PROPOSED POST-MIGRATION VALIDATION ONLY. Read-only. Do not treat as an applied migration.

select n.nspname as schema, c.relname as name, c.relkind, c.relrowsecurity as rls
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname like 'academy_%'
order by c.relname;

select table_name, column_name
from information_schema.columns
where table_schema = 'public'
  and table_name like 'academy_%'
  and column_name in ('organization_id', 'completed_at', 'linked_driver_id', 'cycle_number')
order by 1, 2;

select conrelid::regclass as table_name, conname, pg_get_constraintdef(oid) as definition
from pg_constraint
where conrelid::regclass::text like '%academy_%'
order by 1, 2;

select tablename, indexname, indexdef
from pg_indexes
where schemaname = 'public' and tablename like 'academy_%'
order by 1, 2;

select c.relname as table_name, c.relacl::text as acl
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relname like 'academy_%'
order by 1;

select grantee, table_name, privilege_type
from information_schema.role_table_grants
where table_schema = 'public'
  and table_name like 'academy_%'
order by 1, 2, 3;

select pol.polname, cls.relname, pol.polroles::regrole[] as roles
from pg_policy pol
join pg_class cls on cls.oid = pol.polrelid
where cls.relname like 'academy_%'
order by 2, 1;

select tgname, tgrelid::regclass, tgenabled
from pg_trigger
where not tgisinternal and tgrelid::regclass::text like '%academy_%'
order by 2, 1;

select p.proname, p.prosecdef as security_definer, p.proconfig
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname like 'academy_%'
order by 1;

select routine_name, grantee, privilege_type
from information_schema.routine_privileges
where routine_schema = 'public'
  and routine_name like 'academy_%'
order by 1, 2;

-- Existing production tables must still exist and must not have been rewritten by Academy.
select c.relname, c.relrowsecurity as rls
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relkind = 'r'
  and c.relname in ('organizations', 'organization_members', 'drivers', 'chauffeur_profiles')
order by 1;
