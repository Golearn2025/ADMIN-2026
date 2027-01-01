-- ALREADY APPLIED on VL NEW (ruskhucrvjvuuzwlboqn).
-- Version: 20270101200650
-- Name: academy_media_library
-- History reconciliation only. DO NOT EXECUTE this migration again.
-- The approved SQL body below is recorded so repository history matches production.
-- Review source: docs/vantage-academy/proposed-sql/004-academy-media-library.sql (revision 3, commit e0decc4105ded4b8deda85e533de2390770dd152)
-- Applied verbatim, including the outer BEGIN/COMMIT.
--

-- PROPOSED ONLY. Do not execute against VL NEW or any live project without owner approval.
-- Phase 2C.2 Academy Media Library. Final revision 3.
-- Target after approval: VL NEW (ruskhucrvjvuuzwlboqn).
-- Keep outside supabase/migrations until approved.
--
-- This migration runs BEFORE the bucket exists. The private bucket academy-media is
-- created afterwards through the Supabase Storage API. See
-- 004-academy-media-storage-provisioning.md. No rows are written to storage.* here.
--
-- Object layout: {organization_id}/{media_id}/original.{jpg|png|webp|heic}
--                {organization_id}/{media_id}/display.jpg
--                {organization_id}/{media_id}/thumb.jpg

begin;

set local lock_timeout = '5s';

-- 1. Guard.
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

-- 2. No direct client access. RESTRICTIVE, so it grants nothing on any bucket.
create policy academy_media_storage_deny_client
  on storage.objects
  as restrictive
  for all
  to anon, authenticated
  using (bucket_id <> 'academy-media')
  with check (bucket_id <> 'academy-media');

-- 3. Categories managed from Academy Admin. The default category cannot be archived.
create table public.academy_media_categories (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  name text not null check (name = btrim(name) and char_length(name) between 2 and 60),
  is_default boolean not null default false,
  sort_order integer not null default 100,
  archived_at timestamptz null,
  created_by uuid null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, organization_id),
  check (not (is_default and archived_at is not null))
);
create unique index academy_media_categories_name_key
  on public.academy_media_categories (organization_id, lower(name));
create unique index academy_media_categories_default_key
  on public.academy_media_categories (organization_id) where is_default;

create function public.academy_seed_media_categories(p_organization_id uuid)
returns void
language plpgsql
set search_path = public, pg_temp
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('academy_media_categories:' || p_organization_id::text, 0));
  if exists (select 1 from public.academy_media_categories where organization_id = p_organization_id) then
    return;
  end if;
  insert into public.academy_media_categories (organization_id, name, is_default, sort_order)
  select p_organization_id, seed.name, seed.name = 'General', seed.position::integer
  from unnest(array[
    'Brand Assets', 'Chauffeurs', 'Fleet', 'Vehicle Interior', 'Airports',
    'Hotels & Hospitality', 'VIP & Corporate', 'Training Scenarios',
    'Course Covers', 'Certificates', 'General'
  ]) with ordinality as seed(name, position);
end;
$$;

select public.academy_seed_media_categories(organization_id)
from (select distinct organization_id from public.academy_courses) orgs;

-- 4. File metadata on the existing academy_media table. storage_key is the original path.
--    The 10,000,000 byte limit stays below the 10 MiB request buffer of Next.js middleware.
alter table public.academy_media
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
  add constraint academy_media_text_check check (
    char_length(btrim(alt)) between 1 and 300
    and char_length(caption) <= 500
    and char_length(original_name) between 1 and 255
  ),
  add constraint academy_media_focal_check check (focal_x between 0 and 100 and focal_y between 0 and 100),
  add constraint academy_media_mime_check check (mime_type in ('image/jpeg', 'image/png', 'image/webp', 'image/heic')),
  add constraint academy_media_size_check check (byte_size between 1 and 10000000),
  add constraint academy_media_dimensions_check check (width between 320 and 8000 and height between 320 and 8000),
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

create index academy_media_org_created_idx on public.academy_media (organization_id, created_at desc);
create index academy_media_org_sha256_idx on public.academy_media (organization_id, sha256);
create index academy_media_replaces_idx on public.academy_media (replaces_media_id, organization_id)
  where replaces_media_id is not null;

-- 5. Library organisation (category, archive) lives apart from content, so media frozen
--    by academy_media_historical_immutable can still be filed or hidden.
create table public.academy_media_library_state (
  media_id uuid primary key,
  organization_id uuid not null references public.organizations(id) on delete restrict,
  category_id uuid not null,
  archived_at timestamptz null,
  archived_by uuid null,
  updated_at timestamptz not null default now(),
  foreign key (media_id, organization_id)
    references public.academy_media(id, organization_id) on delete restrict,
  foreign key (category_id, organization_id)
    references public.academy_media_categories(id, organization_id) on delete restrict
);
create index academy_media_library_state_org_idx on public.academy_media_library_state (organization_id);
create index academy_media_library_state_category_idx
  on public.academy_media_library_state (category_id, organization_id);

-- 6. Upload journal. id becomes academy_media.id when the upload is finalised.
create table public.academy_media_uploads (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  idempotency_key uuid not null,
  status text not null default 'pending' check (status in ('pending', 'completed', 'abandoned')),
  attempts integer not null default 1 check (attempts >= 1),
  last_error text null check (char_length(last_error) <= 300),
  alt text not null check (char_length(btrim(alt)) between 1 and 300),
  caption text not null default '' check (char_length(caption) <= 500),
  category_id uuid not null,
  focal_x smallint not null default 50 check (focal_x between 0 and 100),
  focal_y smallint not null default 40 check (focal_y between 0 and 100),
  original_name text not null check (char_length(original_name) between 1 and 255),
  mime_type text not null check (mime_type in ('image/jpeg', 'image/png', 'image/webp', 'image/heic')),
  byte_size integer not null check (byte_size between 1 and 10000000),
  width integer not null check (width between 320 and 8000),
  height integer not null check (height between 320 and 8000),
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  replaces_media_id uuid null,
  created_by uuid null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  cleaned_at timestamptz null,
  unique (organization_id, idempotency_key),
  check (cleaned_at is null or status = 'abandoned'),
  foreign key (category_id, organization_id)
    references public.academy_media_categories(id, organization_id) on delete restrict,
  foreign key (replaces_media_id, organization_id)
    references public.academy_media(id, organization_id) on delete restrict
);
create index academy_media_uploads_open_idx on public.academy_media_uploads (organization_id, updated_at)
  where status = 'pending' or (status = 'abandoned' and cleaned_at is null);
create index academy_media_uploads_category_idx on public.academy_media_uploads (category_id, organization_id);
create index academy_media_uploads_replaces_idx on public.academy_media_uploads (replaces_media_id, organization_id)
  where replaces_media_id is not null;

-- 7. Integrity triggers.
create function public.academy_protect_media_file()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'INSERT' then
    if not exists (
      select 1 from public.academy_media_uploads u
      where u.id = new.id and u.organization_id = new.organization_id
        and u.status = 'completed' and u.sha256 = new.sha256
    ) then
      raise exception 'Academy media can only be created by finalising an upload';
    end if;
    return new;
  end if;
  if (to_jsonb(new) - array['alt', 'caption', 'focal_x', 'focal_y', 'updated_at'])
     is distinct from (to_jsonb(old) - array['alt', 'caption', 'focal_x', 'focal_y', 'updated_at']) then
    raise exception 'Academy media files are immutable; upload a replacement instead';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create trigger academy_media_file_immutable
  before insert or update on public.academy_media
  for each row execute function public.academy_protect_media_file();

create function public.academy_protect_media_upload()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'pending' then
      raise exception 'Academy media uploads start as pending';
    end if;
    return new;
  end if;
  if (to_jsonb(new) - array['status', 'attempts', 'last_error', 'updated_at', 'cleaned_at'])
     is distinct from (to_jsonb(old) - array['status', 'attempts', 'last_error', 'updated_at', 'cleaned_at']) then
    raise exception 'Academy media upload details are immutable';
  end if;
  if old.status <> 'pending' and new.status <> old.status then
    raise exception 'Academy media upload is already %', old.status;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create trigger academy_media_uploads_protect
  before insert or update on public.academy_media_uploads
  for each row execute function public.academy_protect_media_upload();

create function public.academy_protect_media_category()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if new.id <> old.id or new.organization_id <> old.organization_id or new.is_default <> old.is_default then
    raise exception 'Academy media category identity is immutable';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create trigger academy_media_categories_protect
  before update on public.academy_media_categories
  for each row execute function public.academy_protect_media_category();

create function public.academy_check_media_library_state()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'UPDATE' and (new.media_id <> old.media_id or new.organization_id <> old.organization_id) then
    raise exception 'Academy media library state identity is immutable';
  end if;
  if (tg_op = 'INSERT' or new.category_id <> old.category_id) and exists (
    select 1 from public.academy_media_categories c where c.id = new.category_id and c.archived_at is not null
  ) then
    raise exception 'This media category is archived';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create trigger academy_media_library_state_check
  before insert or update on public.academy_media_library_state
  for each row execute function public.academy_check_media_library_state();

-- 8. Atomic, idempotent finalisation. The row lock serialises it against abandonment.
create function public.academy_finalize_media_upload(p_organization_id uuid, p_upload_id uuid)
returns uuid
language plpgsql
set search_path = public, pg_temp
as $$
declare
  u public.academy_media_uploads;
  v_prefix text;
  v_original text;
  v_category uuid;
begin
  select * into u from public.academy_media_uploads
  where id = p_upload_id and organization_id = p_organization_id
  for update;
  if not found then
    raise exception 'Academy media upload not found';
  end if;
  if u.status = 'completed' then
    return u.id;
  end if;
  if u.status <> 'pending' then
    raise exception 'Academy media upload was abandoned';
  end if;

  v_prefix := u.organization_id::text || '/' || u.id::text || '/';
  v_original := v_prefix || 'original.' || case u.mime_type
    when 'image/jpeg' then 'jpg' when 'image/png' then 'png'
    when 'image/webp' then 'webp' else 'heic' end;

  if (select count(distinct o.name) from storage.objects o
      where o.bucket_id = 'academy-media'
        and o.name in (v_original, v_prefix || 'display.jpg', v_prefix || 'thumb.jpg')) <> 3 then
    raise exception 'Academy media upload files are incomplete';
  end if;

  v_category := u.category_id;
  if exists (select 1 from public.academy_media_categories c where c.id = v_category and c.archived_at is not null) then
    select c.id into strict v_category from public.academy_media_categories c
    where c.organization_id = u.organization_id and c.is_default;
  end if;

  update public.academy_media_uploads set status = 'completed', last_error = null where id = u.id;

  insert into public.academy_media (
    id, organization_id, storage_key, kind, alt, created_by, caption, focal_x, focal_y,
    original_name, mime_type, byte_size, width, height, sha256, display_key, thumb_key, replaces_media_id
  ) values (
    u.id, u.organization_id, v_original, 'image', u.alt, u.created_by, u.caption, u.focal_x, u.focal_y,
    u.original_name, u.mime_type, u.byte_size, u.width, u.height, u.sha256,
    v_prefix || 'display.jpg', v_prefix || 'thumb.jpg', u.replaces_media_id
  );
  insert into public.academy_media_library_state (media_id, organization_id, category_id)
  values (u.id, u.organization_id, v_category);

  -- A replacement hides the earlier photograph. Existing lessons keep using it.
  if u.replaces_media_id is not null then
    update public.academy_media_library_state
    set archived_at = coalesce(archived_at, now()), archived_by = coalesce(archived_by, u.created_by)
    where media_id = u.replaces_media_id and organization_id = u.organization_id;
  end if;

  insert into public.academy_audit (organization_id, actor_user_id, action, object_type, object_id, metadata)
  values (
    u.organization_id, u.created_by,
    case when u.replaces_media_id is null then 'media.upload' else 'media.replace' end,
    'media', u.id,
    jsonb_build_object('actor', u.created_by, 'replacesMediaId', u.replaces_media_id)
  );
  return u.id;
end;
$$;

-- 9. Physical file protection, enforced for every caller including service_role.
--    Files can be created only for a pending upload, never overwritten or moved,
--    and deleted only after their upload was abandoned.
--    SECURITY DEFINER is required because the Storage service role cannot read Academy
--    tables. The function lives in a private schema and only runs as a trigger.
create schema academy_private;
revoke all on schema academy_private from public, anon, authenticated;

create function academy_private.guard_media_object()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
  v_status text;
  v_mime text;
  v_file text;
begin
  if tg_op = 'UPDATE' then
    if new.bucket_id is distinct from old.bucket_id
       or new.name is distinct from old.name
       or new.version is distinct from old.version
       or new.archived_at is distinct from old.archived_at
       or new.is_delete_marker is distinct from old.is_delete_marker then
      raise exception 'Academy media files cannot be overwritten or moved';
    end if;
    return new;
  end if;

  v_name := case when tg_op = 'DELETE' then old.name else new.name end;
  if v_name is null or v_name !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[^/]+$' then
    raise exception 'Invalid Academy media path';
  end if;

  select u.status, u.mime_type into v_status, v_mime
  from public.academy_media_uploads u
  where u.organization_id = split_part(v_name, '/', 1)::uuid
    and u.id = split_part(v_name, '/', 2)::uuid;

  if tg_op = 'DELETE' then
    if v_status is distinct from 'abandoned' then
      raise exception 'Academy media files are protected and cannot be deleted';
    end if;
    return old;
  end if;

  v_file := split_part(v_name, '/', 3);
  if v_status is distinct from 'pending' or v_file not in (
    'display.jpg', 'thumb.jpg',
    'original.' || case v_mime when 'image/jpeg' then 'jpg' when 'image/png' then 'png'
      when 'image/webp' then 'webp' else 'heic' end
  ) then
    raise exception 'Academy media files can only be written for a pending upload';
  end if;
  return new;
end;
$$;
revoke all on function academy_private.guard_media_object() from public, anon, authenticated;

create trigger academy_media_guard_insert before insert on storage.objects
  for each row when (new.bucket_id = 'academy-media')
  execute function academy_private.guard_media_object();
create trigger academy_media_guard_update before update on storage.objects
  for each row when (old.bucket_id = 'academy-media' or new.bucket_id = 'academy-media')
  execute function academy_private.guard_media_object();
create trigger academy_media_guard_delete before delete on storage.objects
  for each row when (old.bucket_id = 'academy-media')
  execute function academy_private.guard_media_object();

-- 10. Access. Nothing here can be deleted by the server.
revoke delete on table public.academy_media from service_role;

do $$
declare t text;
begin
  foreach t in array array['academy_media_categories', 'academy_media_library_state', 'academy_media_uploads'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for all to anon, authenticated using (false) with check (false)', t || '_deny_client', t);
    execute format('revoke all on table public.%I from public, anon, authenticated, service_role', t);
    execute format('grant select, insert, update on table public.%I to service_role', t);
    execute format('create trigger %I before truncate on public.%I for each statement execute function public.academy_forbid_truncate()', t || '_no_truncate', t);
  end loop;
end;
$$;

-- 11. Per-use framing. Null means the asset default. Metadata only.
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

-- 12. Existing immutability guard, extended only with the two cover_focal lines.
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

do $$
declare f text;
begin
  foreach f in array array[
    'public.academy_seed_media_categories(uuid)',
    'public.academy_protect_media_file()',
    'public.academy_protect_media_upload()',
    'public.academy_protect_media_category()',
    'public.academy_check_media_library_state()',
    'public.academy_finalize_media_upload(uuid, uuid)'
  ] loop
    execute 'revoke all on function ' || f || ' from public, anon, authenticated';
    execute 'grant execute on function ' || f || ' to service_role';
  end loop;
end;
$$;

commit;
