-- PROPOSED ONLY. Read-only checks after an approved apply.

-- After provisioning. Expected: public = false, 10000000, four MIME types.
select id, public, file_size_limit, allowed_mime_types from storage.buckets where id = 'academy-media';

-- Expected: one RESTRICTIVE policy for anon and authenticated.
select policyname, permissive, roles, cmd from pg_policies
where schemaname = 'storage' and policyname = 'academy_media_storage_deny_client';

-- Expected: three triggers.
select tgname from pg_trigger where tgrelid = 'storage.objects'::regclass and tgname like 'academy_media_guard_%' order by tgname;

-- Expected: 0 rows.
select grantee, table_name, privilege_type from information_schema.role_table_grants
where table_schema = 'public' and table_name like 'academy_media%'
  and (grantee in ('anon', 'authenticated', 'PUBLIC') or (grantee = 'service_role' and privilege_type = 'DELETE'));

-- Expected: all true.
select relname, relrowsecurity from pg_class
where relnamespace = 'public'::regnamespace and relkind = 'r' and relname like 'academy_media%';

-- Expected: 11 per organisation with a course, one default.
select organization_id, count(*) as categories, count(*) filter (where is_default) as defaults
from public.academy_media_categories group by organization_id;

select tgname from pg_trigger where tgrelid = 'public.academy_media'::regclass and not tgisinternal order by tgname;
select count(*) as media_rows from public.academy_media;
