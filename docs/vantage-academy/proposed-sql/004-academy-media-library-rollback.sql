-- PROPOSED ONLY. Rollback for 004. Refuses to run once any upload exists.
-- Delete the empty bucket through the Storage API first.
begin;
set local lock_timeout = '5s';
do $$
begin
  if exists (select 1 from public.academy_media_uploads) or exists (select 1 from public.academy_media) then
    raise exception 'Academy media exists; rollback refused. Disable ACADEMY_MEDIA_STORAGE instead.';
  end if;
  if exists (select 1 from storage.buckets where id = 'academy-media') then
    raise exception 'Remove the empty academy-media bucket through the Storage API first';
  end if;
end;
$$;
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
alter table public.academy_course_versions drop column cover_focal_x, drop column cover_focal_y;
alter table public.academy_lessons drop constraint academy_lessons_image_media_check,
  drop column media_focal_x, drop column media_focal_y;
drop index public.academy_course_versions_cover_media_idx, public.academy_lessons_media_idx;
drop trigger academy_media_guard_insert on storage.objects;
drop trigger academy_media_guard_update on storage.objects;
drop trigger academy_media_guard_delete on storage.objects;
drop schema academy_private cascade;
drop policy academy_media_storage_deny_client on storage.objects;
drop function public.academy_finalize_media_upload(uuid, uuid);
drop trigger academy_media_file_immutable on public.academy_media;
drop table public.academy_media_uploads, public.academy_media_library_state, public.academy_media_categories;
drop function public.academy_seed_media_categories(uuid), public.academy_protect_media_file(),
  public.academy_protect_media_upload(), public.academy_protect_media_category(),
  public.academy_check_media_library_state();
alter table public.academy_media drop constraint academy_media_library_kind_check,
  drop column caption, drop column focal_x, drop column focal_y, drop column original_name,
  drop column mime_type, drop column byte_size, drop column width, drop column height,
  drop column sha256, drop column display_key, drop column thumb_key, drop column replaces_media_id;
drop index public.academy_media_org_created_idx;
grant delete on table public.academy_media to service_role;
commit;
