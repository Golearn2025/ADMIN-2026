-- PROPOSED VALIDATION ONLY. Read-only. Do not treat as an applied migration.

select n.nspname as schema, c.relname as name, c.relkind, c.relrowsecurity as rls
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname like 'academy_%'
order by c.relname;

select conrelid::regclass as table_name, conname, pg_get_constraintdef(oid) as definition
from pg_constraint
where conrelid::regclass::text like 'academy_%'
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

select pol.polname, cls.relname
from pg_policy pol
join pg_class cls on cls.oid = pol.polrelid
where cls.relname like 'academy_%';

select tgname, tgrelid::regclass
from pg_trigger
where not tgisinternal and tgrelid::regclass::text like 'academy_%'
order by 2, 1;
