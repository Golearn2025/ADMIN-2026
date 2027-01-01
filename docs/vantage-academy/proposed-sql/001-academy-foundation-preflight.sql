-- PROPOSED PRE-MIGRATION VERIFICATION ONLY. Read-only. Do not execute as a migration.
-- Target after approval: VL NEW (ruskhucrvjvuuzwlboqn)
-- Abort the later approved apply if any check below fails.

-- 1. Academy objects must be absent.
select n.nspname as schema, c.relname as name, c.relkind
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where c.relname like 'academy_%'
order by 1, 2;

select p.proname
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where p.proname like 'academy_%'
order by 1;

-- 2. Required reused identities must exist. No row contents.
select c.relname, c.relrowsecurity as rls
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relkind = 'r'
  and c.relname in ('organizations', 'organization_members', 'drivers')
order by 1;

select table_name, column_name
from information_schema.columns
where table_schema = 'public'
  and (
    (table_name = 'organizations' and column_name = 'id')
    or (table_name = 'organization_members' and column_name in ('organization_id', 'user_id', 'role'))
    or (table_name = 'drivers' and column_name in ('id', 'organization_id', 'user_id'))
  )
order by 1, 2;

-- 3. Aggregate counts only. No personal data.
select
  (select count(*) from public.organizations) as organizations,
  (select count(*) from public.drivers) as drivers,
  (select count(*) from public.organization_members) as organization_members;

-- 4. Existing production objects Academy must not alter.
select c.relname
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relkind = 'r'
  and (
    c.relname like 'chauffeur_%'
    or c.relname in ('organizations', 'organization_members', 'drivers', 'vehicles')
  )
order by 1;

-- 5. Live migration history. Academy must not depend on missing Phase 6 rows.
select count(*) as migration_count, max(version) as latest_version
from supabase_migrations.schema_migrations;

select version, name
from supabase_migrations.schema_migrations
where version like '20261231%'
   or name ilike '%phase6%'
   or name ilike '%academy%'
order by version;

-- 6. Questionnaire v1 remains the live professional questionnaire.
select version_code, is_active, (published_at is not null) as published
from public.chauffeur_questionnaire_versions
order by version_code;
