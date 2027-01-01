-- PROPOSED ONLY. Do not execute against VL NEW or any live project.
-- Phase 2C.2 Academy Media Library. Revision 2. Awaiting owner approval.
-- Target after approval: VL NEW (ruskhucrvjvuuzwlboqn).
-- Keep outside supabase/migrations until approved.
--
-- STORAGE CONFIG
--   Bucket:            academy-media (private, public = false)
--   File size limit:   12582912 bytes (12 MiB)
--   Allowed MIME:      image/jpeg, image/png, image/webp, image/heic
--   Object layout:     {organization_id}/{media_id}/original.{jpg|png|webp|heic}
--                      {organization_id}/{media_id}/display.jpg   (max edge 1600 px, quality 82)
--                      {organization_id}/{media_id}/thumb.jpg     (max edge 360 px, quality 72)
--   Upload:            server only, after requireAcademyAdmin(); upsert = false.
--                      Objects are written first, then the academy_media row.
--                      If the row insert fails, only the new unreferenced objects are removed.
--   Validation:        magic-byte sniffing (client MIME ignored), 12 MiB, 320-8000 px per edge.
--                      Derivatives are re-encoded, which strips EXIF/GPS metadata.
--   Delivery:          durable ref academy_media.id. The authenticated route
--                      /api/admin/academy/media/{id}/file?variant=... checks the organisation
--                      and redirects to a signed URL valid for 120 seconds.
--                      Signed URLs are never stored.
--   Replacement:       creates a new academy_media row (replaces_media_id) and new objects.
--                      Existing objects and rows are never overwritten.
--   Archive:           separate academy_media_archive row, so published media can be hidden
--                      from pickers without mutating historical content.
--   Credentials:       service_role stays on the server.

begin;

set local lock_timeout = '5s';

-- 1. Guard: this migration expects an empty media table and an unused bucket name.
do $$
begin
  if exists (select 1 from public.academy_media) then
    raise exception 'academy_media is not empty; review before applying';
  end if;
  if exists (select 1 from storage.buckets where id = 'academy-media' or name = 'academy-media') then
    raise exception 'Storage bucket academy-media already exists; review before applying';
  end if;
end;
$$;

-- 2. Private bucket.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'academy-media',
  'academy-media',
  false,
  12582912,
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic']
);

-- 3. Storage policy. RESTRICTIVE, so it can only remove access to academy-media
--    and grants nothing on any other bucket. No permissive policy is created.
create policy academy_media_storage_deny_client
  on storage.objects
  as restrictive
  for all
  to anon, authenticated
  using (bucket_id <> 'academy-media')
  with check (bucket_id <> 'academy-media');

-- 4. Metadata on the existing academy_media table. storage_key holds the original path.
alter table public.academy_media
  add column category text not null default 'General',
  add column caption text not null default '',
  add column focal_x smallint not null default 50,
  add column focal_y smallint not null default 40,
  add column original_name text not null,
  add column mime_type text not null,
  add column byte_size integer not null,
  add column width integer not null,
  add column height integer not null,
  add column sha256 text not null,
  add column display_key text not null,
  add column thumb_key text not null,
  add column replaces_media_id uuid null;

alter table public.academy_media
  add constraint academy_media_library_kind_check check (kind = 'image'),
  add constraint academy_media_category_check check (category in (
    'Brand Assets', 'Chauffeurs', 'Fleet', 'Vehicle Interior', 'Airports',
    'Hotels & Hospitality', 'VIP & Corporate', 'Training Scenarios',
    'Course Covers', 'Certificates', 'General'
  )),
  add constraint academy_media_text_check check (
    char_length(btrim(alt)) between 1 and 300
    and char_length(caption) <= 500
    and char_length(original_name) between 1 and 255
  ),
  add constraint academy_media_focal_check check (
    focal_x between 0 and 100 and focal_y between 0 and 100
  ),
  add constraint academy_media_mime_check check (
    mime_type in ('image/jpeg', 'image/png', 'image/webp', 'image/heic')
  ),
  add constraint academy_media_size_check check (byte_size between 1 and 12582912),
  add constraint academy_media_dimensions_check check (
    width between 320 and 8000 and height between 320 and 8000
  ),
  add constraint academy_media_sha256_check check (sha256 ~ '^[0-9a-f]{64}$'),
  add constraint academy_media_paths_check check (
    storage_key = organization_id::text || '/' || id::text || '/original.' ||
      case mime_type
        when 'image/jpeg' then 'jpg'
        when 'image/png' then 'png'
        when 'image/webp' then 'webp'
        when 'image/heic' then 'heic'
      end
    and display_key = organization_id::text || '/' || id::text || '/display.jpg'
    and thumb_key = organization_id::text || '/' || id::text || '/thumb.jpg'
  ),
  add constraint academy_media_replaces_self_check check (replaces_media_id is distinct from id),
  add constraint academy_media_replaces_fk
    foreign key (replaces_media_id, organization_id)
    references public.academy_media(id, organization_id) on delete restrict;

comment on column public.academy_media.storage_key is
  'Durable path of the untouched original in the private academy-media bucket.';

create index academy_media_org_category_idx
  on public.academy_media (organization_id, category, created_at desc);
create index academy_media_org_sha256_idx
  on public.academy_media (organization_id, sha256);
create index academy_media_replaces_idx
  on public.academy_media (replaces_media_id, organization_id)
  where replaces_media_id is not null;

-- 5. File identity is immutable for every row. The existing trigger
--    academy_media_historical_immutable still freezes whole rows used by published versions.
create function public.academy_protect_media_file()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if new.storage_key is distinct from old.storage_key
     or new.display_key is distinct from old.display_key
     or new.thumb_key is distinct from old.thumb_key
     or new.kind is distinct from old.kind
     or new.mime_type is distinct from old.mime_type
     or new.byte_size is distinct from old.byte_size
     or new.width is distinct from old.width
     or new.height is distinct from old.height
     or new.sha256 is distinct from old.sha256
     or new.original_name is distinct from old.original_name
     or new.replaces_media_id is distinct from old.replaces_media_id
     or new.created_by is distinct from old.created_by
     or new.created_at is distinct from old.created_at then
    raise exception 'Academy media files are immutable; upload a replacement instead';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create trigger academy_media_file_immutable
  before update on public.academy_media
  for each row execute function public.academy_protect_media_file();

-- Originals are retained: the server may archive but not delete media rows.
revoke delete on table public.academy_media from service_role;

-- 6. Archive state, kept apart from frozen content.
create table public.academy_media_archive (
  media_id uuid primary key,
  organization_id uuid not null references public.organizations(id) on delete restrict,
  archived_by uuid null,
  archived_at timestamptz not null default now(),
  foreign key (media_id, organization_id)
    references public.academy_media(id, organization_id) on delete restrict
);

create index academy_media_archive_org_idx on public.academy_media_archive (organization_id);

create trigger academy_media_archive_no_truncate
  before truncate on public.academy_media_archive
  for each statement execute function public.academy_forbid_truncate();

alter table public.academy_media_archive enable row level security;
create policy academy_media_archive_deny_client on public.academy_media_archive
  for all to anon, authenticated using (false) with check (false);
revoke all on table public.academy_media_archive from public, anon, authenticated, service_role;
grant select, insert, delete on table public.academy_media_archive to service_role;

-- 7. Per-use framing. Null means the asset default. Metadata only.
alter table public.academy_course_versions
  add column cover_focal_x smallint null,
  add column cover_focal_y smallint null,
  add constraint academy_course_versions_cover_focal_check check (
    (cover_focal_x is null and cover_focal_y is null)
    or (cover_media_id is not null
        and cover_focal_x is not null and cover_focal_y is not null
        and cover_focal_x between 0 and 100 and cover_focal_y between 0 and 100)
  );

alter table public.academy_lessons
  add column media_focal_x smallint null,
  add column media_focal_y smallint null,
  add constraint academy_lessons_media_focal_check check (
    (media_focal_x is null and media_focal_y is null)
    or (media_id is not null
        and media_focal_x is not null and media_focal_y is not null
        and media_focal_x between 0 and 100 and media_focal_y between 0 and 100)
  ),
  add constraint academy_lessons_image_media_check check (template <> 'image' or media_id is not null);

create index academy_course_versions_cover_media_idx
  on public.academy_course_versions (cover_media_id, organization_id)
  where cover_media_id is not null;
create index academy_lessons_media_idx
  on public.academy_lessons (media_id, organization_id)
  where media_id is not null;

-- 8. Extend the existing immutability guard. Only the two cover_focal lines are new.
--    Lesson framing is already covered by the whole-row lesson guard.
create or replace function public.academy_prevent_published_mutation()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if tg_table_name = 'academy_course_versions' then
    if tg_op = 'DELETE' then
      if old.status in ('published', 'superseded', 'archived') then
        raise exception 'Published Academy course versions cannot be deleted';
      end if;
      return old;
    end if;

    if new.id is distinct from old.id
       or new.organization_id is distinct from old.organization_id
       or new.course_id is distinct from old.course_id
       or new.version_number is distinct from old.version_number then
      raise exception 'Academy course version identity is immutable';
    end if;

    if old.status = 'draft' then
      return new;
    end if;

    if old.status in ('published', 'superseded', 'archived')
       and new.status in ('superseded', 'archived')
       and new.title is not distinct from old.title
       and new.description is not distinct from old.description
       and new.cover_media_id is not distinct from old.cover_media_id
       and new.cover_focal_x is not distinct from old.cover_focal_x
       and new.cover_focal_y is not distinct from old.cover_focal_y
       and new.category is not distinct from old.category
       and new.audience is not distinct from old.audience
       and new.estimated_duration_minutes is not distinct from old.estimated_duration_minutes
       and new.required is not distinct from old.required
       and new.language is not distinct from old.language
       and new.content_hash is not distinct from old.content_hash
       and new.published_at is not distinct from old.published_at
       and new.created_by is not distinct from old.created_by
       and new.created_at is not distinct from old.created_at then
      return new;
    end if;

    raise exception 'Published Academy course versions are immutable';
  end if;

  if tg_op = 'DELETE' then
    if public.academy_version_is_frozen(old.course_version_id) then
      raise exception 'Published Academy content is immutable';
    end if;
    return old;
  end if;

  if tg_op = 'INSERT' then
    if public.academy_version_is_frozen(new.course_version_id) then
      raise exception 'Published Academy content is immutable';
    end if;
    return new;
  end if;

  if new.id is distinct from old.id
     or new.organization_id is distinct from old.organization_id then
    raise exception 'Academy content identity and organisation are immutable';
  end if;

  if public.academy_version_is_frozen(old.course_version_id)
     or public.academy_version_is_frozen(new.course_version_id) then
    raise exception 'Published Academy content is immutable';
  end if;

  return new;
end;
$$;

revoke all on function public.academy_protect_media_file() from public, anon, authenticated;
grant execute on function public.academy_protect_media_file() to service_role;

commit;
