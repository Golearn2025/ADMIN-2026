-- PROPOSED ONLY. Do not execute against VL NEW or any live project.
-- Phase 2C.2 Academy Media Library. Review copy only.
-- Does not belong in supabase/migrations until the owner approves apply.
-- Reuses public.academy_media, cover_media_id and lesson media_id.
-- Does not reuse public driver-documents, vehicle-documents, driver-profile-photos,
-- chat-images, email-assets, profile-images or ringtone buckets.
-- Creates no learners, lessons, enrolments, publications or Foundation writes.

begin;

-- Durable metadata that the current academy_media table does not store.
alter table public.academy_media
  add column if not exists category text not null default 'General',
  add column if not exists caption text not null default '',
  add column if not exists focal_x numeric not null default 50,
  add column if not exists focal_y numeric not null default 40,
  add column if not exists original_name text not null default '',
  add column if not exists mime_type text not null default 'image/jpeg',
  add column if not exists byte_size integer not null default 0,
  add column if not exists width integer not null default 0,
  add column if not exists height integer not null default 0,
  add column if not exists original_key text,
  add column if not exists display_key text,
  add column if not exists thumb_key text,
  add column if not exists status text not null default 'ready';

alter table public.academy_media
  drop constraint if exists academy_media_category_check,
  add constraint academy_media_category_check check (
    category in (
      'Brand Assets',
      'Chauffeurs',
      'Fleet',
      'Vehicle Interior',
      'Airports',
      'Hotels & Hospitality',
      'VIP & Corporate',
      'Training Scenarios',
      'Course Covers',
      'Certificates',
      'General'
    )
  ),
  drop constraint if exists academy_media_status_check,
  add constraint academy_media_status_check check (status in ('ready', 'archived')),
  drop constraint if exists academy_media_focal_check,
  add constraint academy_media_focal_check check (
    focal_x >= 0 and focal_x <= 100 and focal_y >= 0 and focal_y <= 100
  ),
  drop constraint if exists academy_media_mime_check,
  add constraint academy_media_mime_check check (
    mime_type in ('image/jpeg', 'image/png', 'image/webp', 'image/heic')
  );

-- storage_key remains the durable original object path:
-- {organization_id}/{media_id}/original.{ext}
-- display_key and thumb_key stay organisation-scoped sibling objects.
-- Framing is metadata only. Original objects are never rewritten by crop.

comment on column public.academy_media.storage_key is
  'Durable original object path in the private academy-media bucket.';

-- Existing triggers remain:
-- academy_media_no_truncate
-- academy_media_historical_immutable / academy_protect_historical_media()
-- Identity and organisation stay immutable. Published references stay immutable.

-- Private bucket. public = false. No anonymous or authenticated listing.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'academy-media',
  'academy-media',
  false,
  12582912,
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

-- Deny direct client access to academy-media only. These policies are RESTRICTIVE
-- so they cannot grant access to any other bucket. Academy Admin APIs use
-- service_role on the server and must still scope every read and write by
-- organization_id. No permissive client policy is created for this bucket.
drop policy if exists academy_media_storage_deny_anon on storage.objects;
create policy academy_media_storage_deny_anon
  on storage.objects
  as restrictive
  for all
  to anon
  using (bucket_id <> 'academy-media')
  with check (bucket_id <> 'academy-media');

drop policy if exists academy_media_storage_deny_authenticated on storage.objects;
create policy academy_media_storage_deny_authenticated
  on storage.objects
  as restrictive
  for all
  to authenticated
  using (bucket_id <> 'academy-media')
  with check (bucket_id <> 'academy-media');

-- Signed URLs are issued only by the server, expire quickly, and are never stored
-- as durable references. Durable refs stay academy_media.id plus storage_key.
-- service_role must never be sent to the browser.

commit;
