-- PROPOSED ONLY. Read-only checks after an approved apply.

-- Expected: public = false, 12582912, four MIME types.
select id, public, file_size_limit, allowed_mime_types from storage.buckets where id = 'academy-media';

-- Expected: one RESTRICTIVE policy for anon and authenticated.
select policyname, permissive, roles, cmd from pg_policies
where schemaname = 'storage' and policyname = 'academy_media_storage_deny_client';

-- Expected: 0 rows.
select grantee, table_name, privilege_type from information_schema.role_table_grants
where table_schema = 'public' and table_name in ('academy_media', 'academy_media_archive')
  and grantee in ('anon', 'authenticated', 'PUBLIC');

-- Expected: false.
select has_table_privilege('service_role', 'public.academy_media', 'DELETE') as can_delete;

select tgname from pg_trigger where tgrelid = 'public.academy_media'::regclass and not tgisinternal order by tgname;

select count(*) as media_rows from public.academy_media;
