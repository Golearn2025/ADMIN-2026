-- Rollback for 006-academy-publishing-learning.sql. Run only with owner approval.
-- Restores the schema left by 005. Never deletes courses, lessons, media, audit or learning rows.
-- Refuses once anything was published, archived or enrolled. In that case choose a forward fix.
-- Afterwards the Admin server detects the missing function and pauses publishing and enrolment.

begin;
set local lock_timeout = '5s';
lock table public.academy_courses, public.academy_course_versions, public.academy_enrolments, public.academy_lesson_progress in share row exclusive mode;

do $$
begin
  if to_regprocedure('public.academy_lifecycle_schema_version()') is null then
    raise exception 'Academy publishing migration is not applied';
  end if;
  if exists (select 1 from public.academy_course_versions where status <> 'draft')
     or exists (select 1 from public.academy_courses where status <> 'draft')
     or exists (select 1 from public.academy_enrolments)
     or exists (select 1 from public.academy_lesson_progress) then
    raise exception 'Rollback refused: published or learning history exists. Choose a forward fix';
  end if;
end;
$$;

drop trigger academy_courses_lifecycle on public.academy_courses;
drop trigger academy_course_versions_lifecycle on public.academy_course_versions;
drop trigger academy_course_versions_archived on public.academy_course_versions;
drop trigger academy_modules_lifecycle on public.academy_modules;
drop trigger academy_lessons_lifecycle on public.academy_lessons;
drop trigger academy_enrolments_command on public.academy_enrolments;
drop trigger academy_progress_command on public.academy_lesson_progress;

create or replace function public.academy_publication_blockers(p_organization_id uuid, p_version_id uuid)
returns text[] language plpgsql stable set search_path = public, pg_temp as $$
declare
  v_blockers text[] := '{}';
  v_count integer;
  v_assessment jsonb;
  v_certificate jsonb;
  v_needed integer;
  v_critical integer;
  v_pool integer;
  v_pool_critical integer;
begin
  if not exists (select 1 from public.academy_course_versions where id = p_version_id and organization_id = p_organization_id) then
    raise exception 'Academy course version was not found';
  end if;

  select count(*) into v_count from public.academy_lessons where course_version_id = p_version_id;
  if v_count = 0 then v_blockers := v_blockers || 'The course has no lessons'::text; end if;

  select count(*) into v_count from public.academy_modules m
  where m.course_version_id = p_version_id
    and not exists (select 1 from public.academy_lessons l where l.module_id = m.id);
  if v_count > 0 then v_blockers := v_blockers || format('%s modules have no lessons', v_count); end if;

  select count(*) into v_count from public.academy_lessons l
  where l.course_version_id = p_version_id and l.media_id is null
    and (l.template = 'image' or coalesce(jsonb_typeof(l.content #> '{meta,temporaryPhoto}'), 'null') <> 'null');
  if v_count > 0 then v_blockers := v_blockers || format('%s lessons need a permanent photograph', v_count); end if;

  select count(*) into v_count
  from public.academy_lessons l
  cross join lateral jsonb_array_elements(
    case when jsonb_typeof(l.content #> '{meta,review}') = 'array' then l.content #> '{meta,review}' else '[]'::jsonb end) r
  where l.course_version_id = p_version_id and coalesce(r ->> 'status', '') <> 'confirmed';
  if v_count > 0 then v_blockers := v_blockers || format('%s review points are not confirmed', v_count); end if;

  select content -> 'assessment' into v_assessment from public.academy_lessons
  where course_version_id = p_version_id and template = 'final_assessment';
  if v_assessment is not null then
    v_needed := coalesce((v_assessment #>> '{config,questionCount}')::integer, 0);
    v_critical := coalesce((v_assessment #>> '{config,criticalCount}')::integer, 0);
    select count(*), count(*) filter (where (q ->> 'critical')::boolean)
      into v_pool, v_pool_critical
    from jsonb_array_elements(v_assessment -> 'questions') q
    where q ->> 'status' = 'approved' and not (q ->> 'practice')::boolean;
    if v_needed < 1 or v_pool < v_needed then
      v_blockers := v_blockers || format('%s of %s approved exam questions are available', v_pool, v_needed);
    end if;
    if v_pool_critical < v_critical then
      v_blockers := v_blockers || format('%s of %s critical approved exam questions are available', v_pool_critical, v_critical);
    end if;
  end if;

  select content -> 'certificate' into v_certificate from public.academy_lessons
  where course_version_id = p_version_id and template = 'certificate_presentation';
  if v_certificate is not null then
    if v_assessment is null then v_blockers := v_blockers || 'A certificate needs a final assessment'::text; end if;
    if coalesce(v_certificate ->> 'approved', '') <> 'true' then
      v_blockers := v_blockers || 'The certificate settings are not approved'::text;
    end if;
  end if;
  return v_blockers;
end;
$$;

drop function public.academy_record_progress(uuid, uuid, uuid, uuid, text, text, jsonb);
drop function public.academy_withdraw_enrolment(uuid, uuid, uuid);
drop function public.academy_enrol(uuid, uuid, uuid, uuid, jsonb, boolean);
drop function public.academy_archive_course(uuid, uuid, uuid, uuid);
drop function public.academy_create_version_draft(uuid, uuid, uuid, uuid);
drop function public.academy_publish_version(uuid, uuid, uuid, uuid, jsonb);
drop function public.academy_log(uuid, uuid, text, text, uuid, jsonb);
drop function public.academy_lock_course(uuid, uuid, uuid);
drop function public.academy_guard_learning();
drop function public.academy_guard_archived_draft();
drop function public.academy_guard_lifecycle();
drop function public.academy_command_active();
drop function public.academy_lesson_complete(uuid, text, text, jsonb);
drop function public.academy_lesson_questions(uuid, jsonb);
drop function public.academy_text_filled(text, integer);
drop function public.academy_int_between(jsonb, integer, integer);
drop function public.academy_json_list(jsonb);
drop function public.academy_lifecycle_schema_version();
drop function public.academy_lifecycle_schema_version();

drop index public.academy_versions_one_draft_uidx;
drop index public.academy_versions_one_published_uidx;
drop index public.academy_enrolments_version_idx;
drop index public.academy_audit_object_idx;

alter table public.academy_lesson_progress drop constraint academy_progress_answers_check, drop column answers;

notify pgrst, 'reload schema';
commit;
