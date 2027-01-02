-- PROPOSED ONLY. Do not execute without owner approval.
-- Target after approval: VL NEW (ruskhucrvjvuuzwlboqn).
-- Proposed name: academy_publishing_learning
--
-- Academy step 2: atomic publication, new drafts from published versions, archiving,
-- individual and bulk enrolment, and validated learner progress.
-- Touches only public.academy_* objects. Creates no tables and changes no existing rows.
-- Reads public.organization_members and public.drivers for authorisation.
-- All functions are SECURITY INVOKER and executable by service_role only.
-- Later exam attempts and certificates attach to academy_enrolments (id, course_version_id),
-- which already pins every enrolment to one immutable version.

begin;
set local lock_timeout = '5s';

-- 1. Guard.
do $$
begin
  if to_regprocedure('public.academy_content_schema_version()') is null then
    raise exception 'Academy migration 005 must be applied first';
  end if;
  if to_regprocedure('public.academy_lifecycle_schema_version()') is not null then
    raise exception 'Academy publishing migration is already applied';
  end if;
  if exists (select 1 from public.academy_course_versions where status <> 'draft')
     or exists (select 1 from public.academy_courses where status <> 'draft')
     or exists (select 1 from public.academy_enrolments) then
    raise exception 'Published versions or enrolments already exist; review them before applying this migration';
  end if;
end;
$$;

lock table public.academy_courses, public.academy_course_versions, public.academy_enrolments, public.academy_lesson_progress in share row exclusive mode;

create function public.academy_lifecycle_schema_version()
returns integer language sql immutable set search_path = public, pg_temp as $$ select 1 $$;

-- 2. Structure.
create unique index academy_versions_one_draft_uidx on public.academy_course_versions (course_id) where status = 'draft';
create unique index academy_versions_one_published_uidx on public.academy_course_versions (course_id) where status = 'published';
create index academy_enrolments_version_idx on public.academy_enrolments (organization_id, course_version_id);
create index academy_audit_object_idx on public.academy_audit (organization_id, object_id, created_at desc);

-- Questions answered correctly so far in a multi-question lesson: { "<question id>": "<answer id>" }.
alter table public.academy_lesson_progress
  add column answers jsonb not null default '{}'::jsonb,
  add constraint academy_progress_answers_check check (jsonb_typeof(answers) = 'object' and pg_column_size(answers) <= 16000);

-- 3. Helpers.
create function public.academy_json_list(p jsonb)
returns jsonb language sql immutable set search_path = public, pg_temp as $$
  select case when jsonb_typeof(p) = 'array' then p else '[]'::jsonb end
$$;

create function public.academy_int_between(p jsonb, p_min integer, p_max integer)
returns boolean language sql immutable set search_path = public, pg_temp as $$
  select case when jsonb_typeof(p) = 'number' and (p #>> '{}') ~ '^[0-9]{1,6}$'
              then (p #>> '{}')::integer between p_min and p_max else false end
$$;

create function public.academy_text_filled(p text, p_max integer default 100000)
returns boolean language sql immutable set search_path = public, pg_temp as $$
  select char_length(btrim(coalesce(p, ''))) between 1 and p_max
$$;

-- Questions a learner must answer in one lesson, in stored or bank-backed form.
-- Returns [{ id, correct, options: [id...] }].
create function public.academy_lesson_questions(p_version_id uuid, p_content jsonb)
returns jsonb language plpgsql stable set search_path = public, pg_temp as $$
declare
  v_bank jsonb;
  v_list jsonb;
begin
  if p_content ? 'questionRefs' then
    select content #> '{assessment,questions}' into v_bank from public.academy_lessons
    where course_version_id = p_version_id and template = 'final_assessment';
    select coalesce(jsonb_agg(jsonb_build_object('id', q ->> 'id', 'correct', q ->> 'correctOptionId',
      'options', (select coalesce(jsonb_agg(o ->> 'id'), '[]'::jsonb) from jsonb_array_elements(public.academy_json_list(q -> 'options')) o))
      order by r.n), '[]'::jsonb) into v_list
    from jsonb_array_elements_text(public.academy_json_list(p_content -> 'questionRefs')) with ordinality r(id, n)
    join jsonb_array_elements(public.academy_json_list(v_bank)) q on q ->> 'id' = r.id;
    return v_list;
  end if;
  if jsonb_typeof(p_content -> 'practice') is distinct from 'object' then return '[]'::jsonb; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', coalesce(nullif(q ->> 'id', ''), 'q' || n), 'correct', q ->> 'correctAnswerId',
    'options', (select coalesce(jsonb_agg(o ->> 'id'), '[]'::jsonb) from jsonb_array_elements(public.academy_json_list(q -> 'answers')) o))
    order by n), '[]'::jsonb) into v_list
  from jsonb_array_elements(jsonb_build_array(p_content -> 'practice') || public.academy_json_list(p_content -> 'questions')) with ordinality e(q, n);
  return v_list;
end;
$$;

create function public.academy_lesson_complete(p_version_id uuid, p_title text, p_template text, p_content jsonb)
returns boolean language plpgsql stable set search_path = public, pg_temp as $$
declare
  v_questions jsonb;
begin
  if char_length(btrim(coalesce(p_title, ''))) not between 2 and 120 then return false; end if;
  if p_template in ('final_assessment', 'certificate_presentation') then return true; end if;
  v_questions := public.academy_lesson_questions(p_version_id, p_content);
  if exists (select 1 from jsonb_array_elements(v_questions) q
             where jsonb_array_length(q -> 'options') < 2 or not coalesce((q -> 'options') ? (q ->> 'correct'), false)) then
    return false;
  end if;
  if (select count(*) <> count(distinct q ->> 'id') from jsonb_array_elements(v_questions) q) then return false; end if;
  if jsonb_array_length(v_questions) > 1 and (
    select count(*) <> count(distinct o) from jsonb_array_elements(v_questions) q, jsonb_array_elements_text(q -> 'options') o) then
    return false;
  end if;
  return case p_template
    when 'text' then public.academy_text_filled(p_content ->> 'statement') or public.academy_text_filled(p_content ->> 'body')
    when 'image' then public.academy_text_filled(p_content ->> 'statement') or public.academy_text_filled(p_content ->> 'body')
    when 'do_dont' then jsonb_array_length(public.academy_json_list(p_content #> '{comparison,doItems}')) > 0
                    and jsonb_array_length(public.academy_json_list(p_content #> '{comparison,dontItems}')) > 0
    when 'interactive_scenario' then jsonb_array_length(v_questions) > 0
    when 'knowledge_check' then jsonb_array_length(v_questions) > 0
    when 'conversation_simulation' then jsonb_array_length(public.academy_json_list(p_content #> '{conversation,turns}')) >= 2
    when 'interactive_checklist' then jsonb_array_length(public.academy_json_list(p_content #> '{checklist,items}')) >= 2
    when 'process_timeline' then jsonb_array_length(public.academy_json_list(p_content #> '{timeline,steps}')) >= 2
    when 'rules_policy' then jsonb_array_length(public.academy_json_list(p_content #> '{policy,rules}')) >= 1
    else false
  end;
end;
$$;

-- 4. Publication checks, extending those of 005.
create or replace function public.academy_publication_blockers(p_organization_id uuid, p_version_id uuid)
returns text[] language plpgsql stable set search_path = public, pg_temp as $$
declare
  v_version public.academy_course_versions;
  v_blockers text[] := '{}';
  v_count integer;
  v_assessment jsonb;
  v_config jsonb;
  v_certificate jsonb;
  v_needed integer;
  v_critical integer;
  v_pool integer;
  v_pool_critical integer;
begin
  select * into v_version from public.academy_course_versions where id = p_version_id and organization_id = p_organization_id;
  if not found then raise exception 'Academy course version was not found'; end if;

  if char_length(btrim(v_version.title)) not between 3 and 120 or not public.academy_text_filled(v_version.category) then
    v_blockers := v_blockers || 'The course details are incomplete'::text;
  end if;

  select count(*) into v_count from public.academy_lessons
  where course_version_id = p_version_id and template not in ('final_assessment', 'certificate_presentation');
  if v_count = 0 then v_blockers := v_blockers || 'The course has no lessons'::text; end if;

  select count(*) into v_count from public.academy_modules m
  where m.course_version_id = p_version_id
    and (char_length(btrim(m.title)) < 2 or not exists (select 1 from public.academy_lessons l where l.module_id = m.id));
  if v_count > 0 then v_blockers := v_blockers || format('%s modules are incomplete', v_count); end if;

  select count(*) into v_count from public.academy_lessons l
  where l.course_version_id = p_version_id and not public.academy_lesson_complete(p_version_id, l.title, l.template, l.content);
  if v_count > 0 then v_blockers := v_blockers || format('%s lessons are incomplete', v_count); end if;

  select count(*) into v_count from public.academy_lessons l
  where l.course_version_id = p_version_id and l.media_id is null
    and (l.template = 'image' or coalesce(jsonb_typeof(l.content #> '{meta,temporaryPhoto}'), 'null') <> 'null');
  if v_count > 0 then v_blockers := v_blockers || format('%s lessons need a permanent photograph', v_count); end if;

  select count(*) into v_count
  from public.academy_lessons l
  cross join lateral jsonb_array_elements(public.academy_json_list(l.content #> '{meta,review}')) r
  where l.course_version_id = p_version_id and coalesce(r ->> 'status', '') <> 'confirmed';
  if v_count > 0 then v_blockers := v_blockers || format('%s review points are not confirmed', v_count); end if;

  select content -> 'assessment' into v_assessment from public.academy_lessons
  where course_version_id = p_version_id and template = 'final_assessment';
  if v_assessment is not null then
    v_config := v_assessment -> 'config';
    if not (public.academy_int_between(v_config -> 'questionCount', 1, 200)
            and public.academy_int_between(v_config -> 'passMarkPercent', 1, 100)
            and public.academy_int_between(v_config -> 'timeLimitMinutes', 1, 180)
            and public.academy_int_between(v_config -> 'maxAttempts', 1, 20)
            and public.academy_int_between(v_config -> 'retryDelayHours', 0, 2160)
            and public.academy_int_between(v_config -> 'criticalCount', 0, 50)) then
      v_blockers := v_blockers || 'The exam rules are incomplete'::text;
    else
      v_needed := (v_config ->> 'questionCount')::integer;
      v_critical := (v_config ->> 'criticalCount')::integer;
      if v_critical > v_needed then v_blockers := v_blockers || 'The exam rules are incomplete'::text; end if;
      select count(*), count(*) filter (where q ->> 'critical' = 'true')
        into v_pool, v_pool_critical
      from jsonb_array_elements(public.academy_json_list(v_assessment -> 'questions')) q
      where q ->> 'status' = 'approved' and q ->> 'practice' = 'false';
      if v_pool < v_needed then
        v_blockers := v_blockers || format('%s of %s approved exam questions are available', v_pool, v_needed);
      end if;
      if v_pool_critical < v_critical then
        v_blockers := v_blockers || format('%s of %s critical approved exam questions are available', v_pool_critical, v_critical);
      end if;
    end if;
    select count(*) into v_count from jsonb_array_elements(public.academy_json_list(v_assessment -> 'questions')) q
    where not (public.academy_text_filled(q ->> 'explanation') and public.academy_text_filled(q ->> 'moduleKey')
               and public.academy_text_filled(q ->> 'moduleTitle'));
    if v_count > 0 then v_blockers := v_blockers || format('%s questions in the bank are incomplete', v_count); end if;
  end if;

  select content -> 'certificate' into v_certificate from public.academy_lessons
  where course_version_id = p_version_id and template = 'certificate_presentation';
  if v_certificate is not null then
    if v_assessment is null then v_blockers := v_blockers || 'A certificate needs a final assessment'::text; end if;
    if not (public.academy_text_filled(v_certificate ->> 'programmeTitle', 80)
            and public.academy_text_filled(v_certificate ->> 'programmeVersion', 20)
            and public.academy_text_filled(v_certificate ->> 'signatoryTitle', 60)
            and public.academy_int_between(v_certificate -> 'validityMonths', 0, 120)) then
      v_blockers := v_blockers || 'The certificate settings are incomplete'::text;
    end if;
    if coalesce(v_certificate ->> 'approved', '') <> 'true' then
      v_blockers := v_blockers || 'The certificate settings are not approved'::text;
    end if;
  end if;
  return v_blockers;
end;
$$;

-- 5. Lifecycle, enrolment and progress change only through the commands below.
--    The marker stops accidental direct writes by server code. API clients cannot reach these tables.
create function public.academy_command_active()
returns boolean language sql stable set search_path = public, pg_temp as $$
  select coalesce(current_setting('academy.command', true), '') = 'on'
$$;

create function public.academy_guard_lifecycle()
returns trigger language plpgsql set search_path = public, pg_temp as $$
declare
  v_course_status text;
begin
  if tg_table_name = 'academy_courses' then
    if tg_op = 'INSERT' then
      if new.status <> 'draft' or new.current_published_version_id is not null then
        raise exception 'Academy courses must be created as drafts';
      end if;
      return new;
    end if;
    if (new.status is distinct from old.status
        or new.current_published_version_id is distinct from old.current_published_version_id
        or (old.current_draft_version_id is not null and new.current_draft_version_id is distinct from old.current_draft_version_id)
        or (old.status <> 'draft' and new.current_draft_version_id is distinct from old.current_draft_version_id))
       and not public.academy_command_active() then
      raise exception 'Academy course lifecycle changes require a publishing command';
    end if;
    return new;
  end if;

  if tg_table_name = 'academy_course_versions' then
    if tg_op = 'INSERT' then
      if not public.academy_command_active() and exists (select 1 from public.academy_course_versions where course_id = new.course_id) then
        raise exception 'Further Academy versions require a publishing command';
      end if;
      return new;
    end if;
    if tg_op = 'DELETE' then
      if exists (select 1 from public.academy_course_versions where course_id = old.course_id and status <> 'draft') then
        raise exception 'Academy version history cannot be deleted';
      end if;
      return old;
    end if;
    if new.status is distinct from old.status then
      if not public.academy_command_active() then
        raise exception 'Academy version lifecycle changes require a publishing command';
      end if;
      if (old.status, new.status) not in (('draft', 'published'), ('published', 'superseded'), ('published', 'archived')) then
        raise exception 'Academy version cannot move from % to %', old.status, new.status;
      end if;
    end if;
    return new;
  end if;

  -- Content of an archived course is read-only.
  select c.status into v_course_status
  from public.academy_course_versions v join public.academy_courses c on c.id = v.course_id
  where v.id = case when tg_op = 'DELETE' then old.course_version_id else new.course_version_id end;
  if v_course_status = 'archived' then raise exception 'Archived Academy courses cannot be changed' using errcode = 'PT409'; end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

create function public.academy_guard_archived_draft()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if old.status = 'draft' and exists (select 1 from public.academy_courses where id = old.course_id and status = 'archived') then
    raise exception 'Archived Academy courses cannot be changed' using errcode = 'PT409';
  end if;
  return new;
end;
$$;

create trigger academy_courses_lifecycle before insert or update on public.academy_courses
  for each row execute function public.academy_guard_lifecycle();
create trigger academy_course_versions_lifecycle before insert or update or delete on public.academy_course_versions
  for each row execute function public.academy_guard_lifecycle();
create trigger academy_course_versions_archived before update on public.academy_course_versions
  for each row execute function public.academy_guard_archived_draft();
create trigger academy_modules_lifecycle before insert or update or delete on public.academy_modules
  for each row execute function public.academy_guard_lifecycle();
create trigger academy_lessons_lifecycle before insert or update or delete on public.academy_lessons
  for each row execute function public.academy_guard_lifecycle();

create function public.academy_guard_learning()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if not public.academy_command_active() then
    raise exception 'Academy enrolment and progress changes require a learning command';
  end if;
  return new;
end;
$$;

create trigger academy_enrolments_command before insert or update on public.academy_enrolments
  for each row execute function public.academy_guard_learning();
create trigger academy_progress_command before insert or update on public.academy_lesson_progress
  for each row execute function public.academy_guard_learning();

-- 6. Publishing commands. Lock order is always course, then version.
create function public.academy_lock_course(p_organization_id uuid, p_actor_user_id uuid, p_course_id uuid)
returns public.academy_courses language plpgsql set search_path = public, pg_temp as $$
declare
  v_course public.academy_courses;
begin
  perform public.academy_assert_admin(p_organization_id, p_actor_user_id);
  select * into v_course from public.academy_courses
  where id = p_course_id and organization_id = p_organization_id for no key update;
  if not found then raise exception 'Academy course was not found' using errcode = 'PT404'; end if;
  perform set_config('academy.command', 'on', true);
  return v_course;
end;
$$;

create function public.academy_log(p_organization_id uuid, p_actor_user_id uuid, p_action text, p_type text, p_object uuid, p_metadata jsonb)
returns void language sql set search_path = public, pg_temp as $$
  insert into public.academy_audit (organization_id, actor_user_id, action, object_type, object_id, metadata)
  values (p_organization_id, p_actor_user_id, p_action, p_type, p_object, p_metadata || jsonb_build_object('actor', p_actor_user_id))
$$;

-- p_expected has the same shape as p_changes.expected of academy_write_draft and must be exact.
create function public.academy_publish_version(p_organization_id uuid, p_actor_user_id uuid, p_course_id uuid, p_version_id uuid, p_expected jsonb)
returns jsonb language plpgsql set search_path = public, pg_temp as $$
declare
  v_course public.academy_courses;
  v_version public.academy_course_versions;
  v_blockers text[];
  v_hash text;
  v_now timestamptz := clock_timestamp();
begin
  v_course := public.academy_lock_course(p_organization_id, p_actor_user_id, p_course_id);
  if v_course.status = 'archived' then raise exception 'Archived Academy courses cannot be published' using errcode = 'PT409'; end if;
  if p_version_id is null or v_course.current_draft_version_id is distinct from p_version_id then
    raise exception 'This draft is no longer the current draft' using errcode = 'PT409';
  end if;
  if jsonb_typeof(p_expected) is distinct from 'object' or not (p_expected ? 'version_updated_at') then
    raise exception 'Publication needs the expected draft state';
  end if;

  -- Reuses the exact concurrency check and the question bank check of draft saves.
  perform public.academy_write_draft(p_organization_id, p_actor_user_id, p_version_id,
    jsonb_build_object('expected', p_expected || '{"exact": true}'::jsonb), false);

  v_blockers := public.academy_publication_blockers(p_organization_id, p_version_id);
  if cardinality(v_blockers) > 0 then
    raise exception 'Academy course cannot be published: %', array_to_string(v_blockers, '; ') using errcode = 'PT422';
  end if;

  select * into v_version from public.academy_course_versions where id = p_version_id;
  select encode(sha256(convert_to(jsonb_build_object(
    'version', to_jsonb(v_version) - array['status', 'content_hash', 'published_at', 'updated_at'],
    'modules', (select coalesce(jsonb_agg(to_jsonb(m) order by m.sort_order), '[]'::jsonb) from public.academy_modules m where m.course_version_id = p_version_id),
    'lessons', (select coalesce(jsonb_agg(to_jsonb(l) order by l.module_id, l.sort_order), '[]'::jsonb) from public.academy_lessons l where l.course_version_id = p_version_id)
  )::text, 'UTF8')), 'hex') into v_hash;

  if v_course.current_published_version_id is not null then
    update public.academy_course_versions set status = 'superseded', updated_at = v_now
    where id = v_course.current_published_version_id and status = 'published';
    perform public.academy_log(p_organization_id, p_actor_user_id, 'course.supersede', 'course_version', v_course.current_published_version_id,
      jsonb_build_object('courseId', p_course_id, 'supersededBy', p_version_id));
  end if;
  update public.academy_course_versions
  set status = 'published', content_hash = v_hash, published_at = v_now, updated_at = v_now where id = p_version_id;
  update public.academy_courses
  set status = 'published', current_published_version_id = p_version_id, current_draft_version_id = null, updated_at = v_now
  where id = p_course_id;
  perform public.academy_log(p_organization_id, p_actor_user_id, 'course.publish', 'course_version', p_version_id,
    jsonb_build_object('courseId', p_course_id, 'versionNumber', v_version.version_number, 'contentHash', v_hash,
      'previousVersionId', v_course.current_published_version_id,
      'lessons', (select count(*) from public.academy_lessons where course_version_id = p_version_id)));
  perform set_config('academy.command', 'off', true);
  return jsonb_build_object('version_id', p_version_id, 'version_number', v_version.version_number, 'content_hash', v_hash);
end;
$$;

create function public.academy_create_version_draft(p_organization_id uuid, p_actor_user_id uuid, p_course_id uuid, p_source_version_id uuid)
returns jsonb language plpgsql set search_path = public, pg_temp as $$
declare
  v_course public.academy_courses;
  v_source public.academy_course_versions;
  v_new uuid := gen_random_uuid();
  v_number integer;
  v_now timestamptz := clock_timestamp();
begin
  v_course := public.academy_lock_course(p_organization_id, p_actor_user_id, p_course_id);
  if v_course.status <> 'published' then raise exception 'Only a published course can get a new draft' using errcode = 'PT409'; end if;
  if v_course.current_draft_version_id is not null then raise exception 'This course already has a draft' using errcode = 'PT409'; end if;
  if p_source_version_id is null or v_course.current_published_version_id is distinct from p_source_version_id then
    raise exception 'The published version has changed' using errcode = 'PT409';
  end if;
  select * into v_source from public.academy_course_versions where id = p_source_version_id and organization_id = p_organization_id;
  select max(version_number) + 1 into v_number from public.academy_course_versions where course_id = p_course_id;

  insert into public.academy_course_versions (id, organization_id, course_id, version_number, status, title, description,
    cover_media_id, cover_focal_x, cover_focal_y, category, audience, estimated_duration_minutes, required, language, created_by)
  values (v_new, p_organization_id, p_course_id, v_number, 'draft', v_source.title, v_source.description,
    v_source.cover_media_id, v_source.cover_focal_x, v_source.cover_focal_y, v_source.category, v_source.audience,
    v_source.estimated_duration_minutes, v_source.required, v_source.language, p_actor_user_id);
  insert into public.academy_modules (organization_id, course_version_id, title, summary, sort_order)
  select p_organization_id, v_new, title, summary, sort_order from public.academy_modules where course_version_id = v_source.id;
  -- Content is copied verbatim: content IDs, review decisions, questions and settings survive.
  insert into public.academy_lessons (organization_id, module_id, course_version_id, title, template, minutes, icon,
    media_id, media_focal_x, media_focal_y, sort_order, content)
  select p_organization_id, n.id, v_new, l.title, l.template, l.minutes, l.icon,
    l.media_id, l.media_focal_x, l.media_focal_y, l.sort_order, l.content
  from public.academy_lessons l
  join public.academy_modules o on o.id = l.module_id
  join public.academy_modules n on n.course_version_id = v_new and n.sort_order = o.sort_order
  where l.course_version_id = v_source.id;

  update public.academy_courses set current_draft_version_id = v_new, updated_at = v_now where id = p_course_id;
  perform public.academy_log(p_organization_id, p_actor_user_id, 'course.new_draft', 'course_version', v_new,
    jsonb_build_object('courseId', p_course_id, 'versionNumber', v_number, 'sourceVersionId', v_source.id));
  perform set_config('academy.command', 'off', true);
  return jsonb_build_object('version_id', v_new, 'version_number', v_number);
end;
$$;

-- Archiving stops new enrolments and edits. Enrolled learners keep their version and may finish it.
create function public.academy_archive_course(p_organization_id uuid, p_actor_user_id uuid, p_course_id uuid, p_expected_version_id uuid)
returns jsonb language plpgsql set search_path = public, pg_temp as $$
declare
  v_course public.academy_courses;
  v_now timestamptz := clock_timestamp();
begin
  v_course := public.academy_lock_course(p_organization_id, p_actor_user_id, p_course_id);
  if v_course.status = 'archived' then raise exception 'This course is already archived' using errcode = 'PT409'; end if;
  if p_expected_version_id is null
     or coalesce(v_course.current_draft_version_id, v_course.current_published_version_id) is distinct from p_expected_version_id then
    raise exception 'The course has changed' using errcode = 'PT409';
  end if;
  perform 1 from public.academy_course_versions where id = v_course.current_draft_version_id for no key update;
  if v_course.current_published_version_id is not null then
    update public.academy_course_versions set status = 'archived', updated_at = v_now where id = v_course.current_published_version_id;
  end if;
  update public.academy_courses set status = 'archived', updated_at = v_now where id = p_course_id;
  perform public.academy_log(p_organization_id, p_actor_user_id, 'course.archive', 'course', p_course_id,
    jsonb_build_object('courseId', p_course_id, 'previousStatus', v_course.status,
      'publishedVersionId', v_course.current_published_version_id, 'draftVersionId', v_course.current_draft_version_id));
  perform set_config('academy.command', 'off', true);
  return jsonb_build_object('course_id', p_course_id, 'status', 'archived');
end;
$$;

-- 7. Enrolment. p_people = [{ driver_id } | { learner_id }]. One transaction for the whole batch.
--    People with an earlier enrolment are skipped, unless p_recertify opens the next cycle.
create function public.academy_enrol(p_organization_id uuid, p_actor_user_id uuid, p_course_id uuid, p_version_id uuid, p_people jsonb, p_recertify boolean default false)
returns jsonb language plpgsql set search_path = public, pg_temp as $$
declare
  v_course public.academy_courses;
  v_person jsonb;
  v_driver uuid;
  v_learner uuid;
  v_paired uuid;
  v_previous public.academy_enrolments;
  v_cycle integer;
  v_id uuid;
  v_out jsonb := '[]'::jsonb;
  v_outcome text;
  v_batch uuid := gen_random_uuid();
begin
  v_course := public.academy_lock_course(p_organization_id, p_actor_user_id, p_course_id);
  if jsonb_typeof(p_people) is distinct from 'array' or jsonb_array_length(p_people) not between 1 and 200 then
    raise exception 'Choose between 1 and 200 people' using errcode = 'PT422';
  end if;
  if v_course.status <> 'published' or p_version_id is null or v_course.current_published_version_id is distinct from p_version_id then
    raise exception 'Enrolment needs the current published version' using errcode = 'PT409';
  end if;

  for v_person in select value from jsonb_array_elements(p_people) loop
    v_driver := (v_person ->> 'driver_id')::uuid;
    v_learner := (v_person ->> 'learner_id')::uuid;
    if (v_driver is null) = (v_learner is null) then raise exception 'Each person needs one identity' using errcode = 'PT422'; end if;
    if v_driver is not null then
      if not exists (select 1 from public.drivers d where d.id = v_driver and d.organization_id = p_organization_id
                     and d.deleted_at is null and coalesce(d.status, '') <> 'inactive') then
        raise exception 'A selected driver is not available for enrolment' using errcode = 'PT422';
      end if;
      perform public.academy_lock_enrolment_identities(null, v_driver);
      select id into v_paired from public.academy_learners where linked_driver_id = v_driver and organization_id = p_organization_id;
      perform public.academy_lock_enrolment_identities(v_paired, v_driver);
    else
      perform public.academy_lock_enrolment_identities(v_learner, null);
      if not exists (select 1 from public.academy_learners l where l.id = v_learner and l.organization_id = p_organization_id
                     and l.status <> 'withdrawn' and l.linked_driver_id is null) then
        raise exception 'A selected learner is not available for enrolment' using errcode = 'PT422';
      end if;
      v_paired := v_learner;
    end if;

    select * into v_previous from public.academy_enrolments e
    where e.course_id = p_course_id and e.organization_id = p_organization_id
      and (e.driver_id = v_driver or e.learner_id = v_paired)
    order by e.cycle_number desc limit 1;

    v_id := null;
    if coalesce(p_recertify, false) then
      if v_previous.id is null or v_previous.status in ('invited', 'active') then
        raise exception 'A new cycle needs a finished or closed enrolment' using errcode = 'PT409';
      end if;
      v_cycle := v_previous.cycle_number + 1;
      v_outcome := 'enrolled';
    elsif v_previous.id is not null then
      v_outcome := 'skipped';
      v_id := v_previous.id;
    else
      v_cycle := 1;
      v_outcome := 'enrolled';
    end if;

    if v_outcome = 'enrolled' then
      insert into public.academy_enrolments (organization_id, course_id, course_version_id, driver_id, learner_id, cycle_number, status)
      values (p_organization_id, p_course_id, p_version_id, v_driver, v_learner, v_cycle, 'active') returning id into v_id;
      perform public.academy_log(p_organization_id, p_actor_user_id,
        case when v_cycle > 1 then 'enrolment.recertify' else 'enrolment.create' end, 'enrolment', v_id,
        jsonb_build_object('courseId', p_course_id, 'versionId', p_version_id, 'cycleNumber', v_cycle,
          'previousEnrolmentId', v_previous.id, 'batchId', v_batch));
    end if;
    v_out := v_out || jsonb_build_array(jsonb_build_object('person_id', coalesce(v_driver, v_learner), 'enrolment_id', v_id, 'outcome', v_outcome));
  end loop;
  perform set_config('academy.command', 'off', true);
  return v_out;
end;
$$;

create function public.academy_withdraw_enrolment(p_organization_id uuid, p_actor_user_id uuid, p_enrolment_id uuid)
returns jsonb language plpgsql set search_path = public, pg_temp as $$
declare
  v_enrolment public.academy_enrolments;
begin
  perform public.academy_assert_admin(p_organization_id, p_actor_user_id);
  select * into v_enrolment from public.academy_enrolments
  where id = p_enrolment_id and organization_id = p_organization_id for update;
  if not found then raise exception 'Academy enrolment was not found' using errcode = 'PT404'; end if;
  if v_enrolment.status not in ('invited', 'active') then raise exception 'This enrolment is already closed' using errcode = 'PT409'; end if;
  perform set_config('academy.command', 'on', true);
  update public.academy_enrolments set status = 'withdrawn', updated_at = clock_timestamp() where id = p_enrolment_id;
  perform public.academy_log(p_organization_id, p_actor_user_id, 'enrolment.withdraw', 'enrolment', p_enrolment_id,
    jsonb_build_object('courseId', v_enrolment.course_id, 'versionId', v_enrolment.course_version_id));
  perform set_config('academy.command', 'off', true);
  return jsonb_build_object('enrolment_id', p_enrolment_id, 'status', 'withdrawn');
end;
$$;

-- 8. Learner progress. The caller passes the verified auth user; ownership is checked here again.
--    p_action: 'open' | 'answer' | 'complete'. Repeating any action is safe.
create function public.academy_record_progress(p_organization_id uuid, p_auth_user_id uuid, p_enrolment_id uuid, p_lesson_id uuid,
  p_action text, p_answer_id text default null, p_checked jsonb default '[]'::jsonb)
returns jsonb language plpgsql set search_path = public, pg_temp as $$
declare
  v_enrolment public.academy_enrolments;
  v_lesson public.academy_lessons;
  v_row public.academy_lesson_progress;
  v_questions jsonb;
  v_question jsonb;
  v_correct boolean;
  v_answers jsonb;
  v_now timestamptz := clock_timestamp();
  v_total integer;
  v_done integer;
  v_module_done boolean := false;
  v_has_exam boolean;
  v_completed boolean := false;
begin
  if p_action is null or p_action not in ('open', 'answer', 'complete') then raise exception 'Unknown progress action' using errcode = 'PT422'; end if;
  select * into v_enrolment from public.academy_enrolments e
  where e.id = p_enrolment_id and e.organization_id = p_organization_id and p_auth_user_id is not null
    and (exists (select 1 from public.drivers d where d.id = e.driver_id and d.auth_user_id = p_auth_user_id
                 and d.organization_id = p_organization_id and d.deleted_at is null and coalesce(d.status, '') <> 'inactive')
      or exists (select 1 from public.academy_learners l
                 left join public.drivers d on d.id = l.linked_driver_id and d.organization_id = p_organization_id
                 where l.id = e.learner_id and l.organization_id = p_organization_id and l.status <> 'withdrawn'
                   and ((l.linked_driver_id is null and l.auth_user_id = p_auth_user_id)
                        or (d.auth_user_id = p_auth_user_id and d.deleted_at is null and coalesce(d.status, '') <> 'inactive'))))
  for update of e;
  if not found then raise exception 'Academy enrolment was not found' using errcode = 'PT404'; end if;
  if v_enrolment.status in ('withdrawn', 'expired') then raise exception 'This enrolment is closed' using errcode = 'PT409'; end if;

  select * into v_lesson from public.academy_lessons where id = p_lesson_id and course_version_id = v_enrolment.course_version_id;
  if not found then raise exception 'Academy lesson was not found' using errcode = 'PT404'; end if;
  if v_lesson.template in ('final_assessment', 'certificate_presentation') then
    raise exception 'Exams and certificates are not available yet' using errcode = 'PT409';
  end if;

  select * into v_row from public.academy_lesson_progress where enrolment_id = p_enrolment_id and lesson_id = p_lesson_id;
  v_questions := public.academy_lesson_questions(v_lesson.course_version_id, v_lesson.content);
  if p_action = 'answer' then
    select q into v_question from jsonb_array_elements(v_questions) q where (q -> 'options') ? p_answer_id limit 1;
    if v_question is null then raise exception 'Choose one of the listed answers' using errcode = 'PT422'; end if;
    v_correct := (v_question ->> 'correct') = p_answer_id;
  end if;

  -- Completed lessons are frozen; revisiting them changes nothing.
  if v_row.status = 'completed' or v_enrolment.status = 'completed' then
    return jsonb_build_object('status', 'completed', 'duplicate', true, 'correct', v_correct);
  end if;

  perform set_config('academy.command', 'on', true);
  if v_enrolment.status = 'invited' then
    update public.academy_enrolments set status = 'active', updated_at = v_now where id = p_enrolment_id;
  end if;
  if v_row.id is null then
    if not exists (select 1 from public.academy_lesson_progress where enrolment_id = p_enrolment_id) then
      perform public.academy_log(p_organization_id, p_auth_user_id, 'enrolment.start', 'enrolment', p_enrolment_id,
        jsonb_build_object('courseId', v_enrolment.course_id, 'versionId', v_enrolment.course_version_id));
    end if;
    insert into public.academy_lesson_progress (organization_id, enrolment_id, lesson_id, course_version_id, status, updated_at)
    values (p_organization_id, p_enrolment_id, p_lesson_id, v_enrolment.course_version_id, 'in_progress', v_now)
    returning * into v_row;
  end if;

  if p_action = 'open' then
    update public.academy_lesson_progress set status = 'in_progress', updated_at = v_now where id = v_row.id;
  elsif p_action = 'answer' then
    v_answers := case when v_correct then v_row.answers || jsonb_build_object(v_question ->> 'id', p_answer_id) else v_row.answers end;
    update public.academy_lesson_progress
    set status = 'in_progress', selected_answer_id = p_answer_id, last_result_correct = v_correct, answers = v_answers, updated_at = v_now
    where id = v_row.id;
  else
    if exists (select 1 from jsonb_array_elements(v_questions) q where (v_row.answers ->> (q ->> 'id')) is distinct from (q ->> 'correct')) then
      raise exception 'Answer every question correctly before completing this lesson' using errcode = 'PT422';
    end if;
    if exists (select 1 from jsonb_array_elements(public.academy_json_list(v_lesson.content #> '{checklist,items}')) i
               where coalesce(i ->> 'required', 'true') <> 'false' and not coalesce(public.academy_json_list(p_checked) ? (i ->> 'id'), false)) then
      raise exception 'Complete every required checklist item before continuing' using errcode = 'PT422';
    end if;
    update public.academy_lesson_progress set status = 'completed', completed_at = v_now, updated_at = v_now where id = v_row.id;

    v_module_done := not exists (
      select 1 from public.academy_lessons l
      where l.module_id = v_lesson.module_id and l.template not in ('final_assessment', 'certificate_presentation')
        and not exists (select 1 from public.academy_lesson_progress p where p.enrolment_id = p_enrolment_id and p.lesson_id = l.id and p.status = 'completed'));
    if v_module_done then
      perform public.academy_log(p_organization_id, p_auth_user_id, 'module.complete', 'enrolment', p_enrolment_id,
        jsonb_build_object('courseId', v_enrolment.course_id, 'moduleId', v_lesson.module_id));
    end if;

    select count(*) filter (where l.template not in ('final_assessment', 'certificate_presentation')),
           count(*) filter (where p.status = 'completed' and l.template not in ('final_assessment', 'certificate_presentation')),
           coalesce(bool_or(l.template = 'final_assessment'), false)
      into v_total, v_done, v_has_exam
    from public.academy_lessons l
    left join public.academy_lesson_progress p on p.enrolment_id = p_enrolment_id and p.lesson_id = l.id
    where l.course_version_id = v_enrolment.course_version_id;
    if v_done = v_total then
      perform public.academy_log(p_organization_id, p_auth_user_id, 'enrolment.material_complete', 'enrolment', p_enrolment_id,
        jsonb_build_object('courseId', v_enrolment.course_id, 'versionId', v_enrolment.course_version_id, 'examRequired', v_has_exam));
      -- With an exam the enrolment stays open for the later exam stage.
      if not v_has_exam then
        update public.academy_enrolments set status = 'completed', completed_at = v_now, updated_at = v_now where id = p_enrolment_id;
        perform public.academy_log(p_organization_id, p_auth_user_id, 'enrolment.complete', 'enrolment', p_enrolment_id,
          jsonb_build_object('courseId', v_enrolment.course_id, 'versionId', v_enrolment.course_version_id));
        v_completed := true;
      end if;
    end if;
  end if;
  perform set_config('academy.command', 'off', true);
  return jsonb_build_object('status', case when p_action = 'complete' then 'completed' else 'in_progress' end,
    'duplicate', false, 'correct', v_correct, 'module_completed', v_module_done, 'enrolment_completed', v_completed);
end;
$$;

-- 9. Access.
do $$
declare f text;
begin
  foreach f in array array[
    'public.academy_lifecycle_schema_version()',
    'public.academy_json_list(jsonb)',
    'public.academy_int_between(jsonb, integer, integer)',
    'public.academy_text_filled(text, integer)',
    'public.academy_lesson_questions(uuid, jsonb)',
    'public.academy_lesson_complete(uuid, text, text, jsonb)',
    'public.academy_command_active()',
    'public.academy_guard_lifecycle()',
    'public.academy_guard_archived_draft()',
    'public.academy_guard_learning()',
    'public.academy_lock_course(uuid, uuid, uuid)',
    'public.academy_log(uuid, uuid, text, text, uuid, jsonb)',
    'public.academy_publish_version(uuid, uuid, uuid, uuid, jsonb)',
    'public.academy_create_version_draft(uuid, uuid, uuid, uuid)',
    'public.academy_archive_course(uuid, uuid, uuid, uuid)',
    'public.academy_enrol(uuid, uuid, uuid, uuid, jsonb, boolean)',
    'public.academy_withdraw_enrolment(uuid, uuid, uuid)',
    'public.academy_record_progress(uuid, uuid, uuid, uuid, text, text, jsonb)'
  ] loop
    execute 'revoke all on function ' || f || ' from public, anon, authenticated';
    execute 'grant execute on function ' || f || ' to service_role';
  end loop;
end;
$$;

notify pgrst, 'reload schema';
commit;
