-- ALREADY APPLIED on VL NEW (ruskhucrvjvuuzwlboqn).
-- Version: 20270102053748
-- Name: academy_content_import
-- History reconciliation only. DO NOT EXECUTE this migration again.
-- The approved SQL body below is recorded so repository history matches production.
-- Review source: docs/vantage-academy/proposed-sql/005-academy-content-import.sql (commit a88e99baeb32c02e63a302cf9fa9e0ff21701223, sha256 bf48bc2c24e0d8c8dbccaab85482f5abd824712eb583a3f311168f300ef29281)
-- Outer BEGIN/COMMIT from the review file were omitted at apply time because the migration runner supplied the transaction.
--

-- PROPOSED ONLY. Do not execute without owner approval.
-- Target after approval: VL NEW (ruskhucrvjvuuzwlboqn).
-- Proposed name: academy_content_import
--
-- Academy step 1: native lesson types, temporary photographs in drafts, one question bank
-- per course version, atomic idempotent import, guarded draft edits and publication checks.
-- Touches only public.academy_* objects. Creates no tables and imports no content.
-- Reads public.organization_members for authorisation, exactly as academy_create_draft_course does.
-- All functions are SECURITY INVOKER and executable by service_role only.

set local lock_timeout = '5s';

-- 1. Guard.
do $$
begin
  if to_regclass('public.academy_command_idempotency') is null
     or to_regclass('public.academy_media_library_state') is null then
    raise exception 'Academy migrations 003 and 004 must be applied first';
  end if;
  if to_regprocedure('public.academy_content_schema_version()') is not null then
    raise exception 'Academy content import migration is already applied';
  end if;
  if exists (select 1 from public.academy_lessons
             where content ? 'storedTemplate' or content ? 'assessment' or content ? 'certificate' or content ? 'questionRefs') then
    raise exception 'Legacy programme lessons exist; review them before applying this migration';
  end if;
end;
$$;

lock table public.academy_course_versions, public.academy_modules, public.academy_lessons in share row exclusive mode;

-- 2. Native lesson types and content rules.
alter table public.academy_lessons
  drop constraint academy_lessons_template_check,
  add constraint academy_lessons_template_check check (template in (
    'text', 'image', 'do_dont', 'interactive_scenario', 'conversation_simulation',
    'interactive_checklist', 'process_timeline', 'rules_policy', 'knowledge_check',
    'final_assessment', 'certificate_presentation'
  )),
  drop constraint academy_lessons_image_media_check,
  -- A temporary photograph is enough in a draft. Publication requires media_id (section 5).
  add constraint academy_lessons_image_media_check check (
    template <> 'image' or media_id is not null
    or coalesce(btrim(content #>> '{meta,temporaryPhoto,asset}'), '') <> ''
  ),
  add constraint academy_lessons_content_check check (
    jsonb_typeof(content) = 'object'
    and not (content ? 'storedTemplate')
    and (content #> '{meta,contentId}' is null
         or (jsonb_typeof(content #> '{meta,contentId}') = 'string'
             and (content #>> '{meta,contentId}') ~ '^[A-Za-z0-9][A-Za-z0-9._-]{1,99}$'))
    and (template = 'final_assessment') = (content ? 'assessment')
    and (template <> 'final_assessment'
         or (coalesce(jsonb_typeof(content #> '{assessment,config}'), '') = 'object'
             and coalesce(jsonb_typeof(content #> '{assessment,questions}'), '') = 'array'))
    and (template = 'certificate_presentation') = (content ? 'certificate')
    and (template <> 'certificate_presentation' or jsonb_typeof(content -> 'certificate') = 'object')
    and (not (content ? 'questionRefs')
         or (template = 'knowledge_check'
             and jsonb_typeof(content -> 'questionRefs') = 'array'
             and coalesce(jsonb_typeof(content -> 'practice'), 'null') = 'null'
             and not (content ? 'questions')))
  );

-- 3. Identity within one organisation and one course version.
create unique index academy_lessons_content_id_uidx
  on public.academy_lessons (organization_id, course_version_id, (content #>> '{meta,contentId}'))
  where content #>> '{meta,contentId}' is not null;

create unique index academy_lessons_programme_uidx
  on public.academy_lessons (organization_id, course_version_id, template)
  where template in ('final_assessment', 'certificate_presentation');

-- 4. Draft writes.
create function public.academy_content_schema_version()
returns integer language sql immutable set search_path = public, pg_temp as $$ select 1 $$;

-- Serialises content writes with imports and publication, and makes updated_at strictly increasing.
create function public.academy_guard_draft_content()
returns trigger language plpgsql set search_path = public, pg_temp as $$
declare
  v_version uuid;
  v_status text;
begin
  if tg_op = 'DELETE' then v_version := old.course_version_id; else v_version := new.course_version_id; end if;
  if tg_op = 'UPDATE' and new.course_version_id is distinct from old.course_version_id then
    raise exception 'Academy content cannot move to another course version';
  end if;
  select status into v_status from public.academy_course_versions where id = v_version for no key update;
  if v_status is not null and v_status <> 'draft' then
    raise exception 'Published Academy content is immutable';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  if tg_table_name = 'academy_lessons' and tg_op = 'UPDATE' then
    new.updated_at := greatest(clock_timestamp(), old.updated_at + interval '1 microsecond');
  end if;
  return new;
end;
$$;

create trigger academy_modules_draft_guard
  before insert or update or delete on public.academy_modules
  for each row execute function public.academy_guard_draft_content();
create trigger academy_lessons_draft_guard
  before insert or update or delete on public.academy_lessons
  for each row execute function public.academy_guard_draft_content();

-- The question bank of a version is the only copy of its knowledge check questions.
create function public.academy_assert_question_bank(p_version_id uuid)
returns void language plpgsql set search_path = public, pg_temp as $$
declare
  v_bank jsonb;
  v_bad text;
begin
  select content #> '{assessment,questions}' into v_bank
  from public.academy_lessons where course_version_id = p_version_id and template = 'final_assessment';

  if v_bank is null then
    if exists (select 1 from public.academy_lessons where course_version_id = p_version_id and content ? 'questionRefs') then
      raise exception 'Knowledge check questions refer to a missing question bank';
    end if;
    return;
  end if;

  if jsonb_array_length(v_bank) > 1000 then raise exception 'The question bank is full'; end if;
  if exists (
    select 1 from jsonb_array_elements(v_bank) q
    where coalesce(q ->> 'id', '') !~ '^[A-Za-z0-9][A-Za-z0-9._-]{1,99}$'
       or coalesce(btrim(q ->> 'text'), '') = ''
       or coalesce(q ->> 'status', '') not in ('draft', 'approved')
       or jsonb_typeof(q -> 'options') is distinct from 'array'
       or jsonb_typeof(q -> 'practice') is distinct from 'boolean'
       or jsonb_typeof(q -> 'critical') is distinct from 'boolean'
  ) then
    raise exception 'The question bank contains an invalid question';
  end if;
  if exists (
    select 1 from jsonb_array_elements(v_bank) q
    where jsonb_array_length(q -> 'options') not between 2 and 6
       or not exists (select 1 from jsonb_array_elements(q -> 'options') o where o ->> 'id' = q ->> 'correctOptionId')
  ) then
    raise exception 'Every question needs 2 to 6 answers and one correct answer';
  end if;
  select q ->> 'id' into v_bad from jsonb_array_elements(v_bank) q group by 1 having count(*) > 1 limit 1;
  if v_bad is not null then raise exception 'Question % is repeated in the question bank', v_bad; end if;

  if exists (
    select 1 from public.academy_lessons l
    where l.course_version_id = p_version_id and l.template = 'knowledge_check'
      and (coalesce(jsonb_typeof(l.content -> 'practice'), 'null') <> 'null' or l.content ? 'questions')
  ) then
    raise exception 'Knowledge check questions must be stored in the question bank';
  end if;

  select r.id into v_bad
  from public.academy_lessons l
  cross join lateral jsonb_array_elements_text(coalesce(l.content -> 'questionRefs', '[]'::jsonb)) r(id)
  where l.course_version_id = p_version_id
    and not exists (select 1 from jsonb_array_elements(v_bank) q where q ->> 'id' = r.id and (q ->> 'practice')::boolean)
  limit 1;
  if v_bad is not null then
    raise exception 'Question % is not a practice question in the bank of this course version', v_bad;
  end if;
end;
$$;

create function public.academy_check_question_bank()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if tg_op = 'DELETE' then
    perform public.academy_assert_question_bank(old.course_version_id);
  else
    perform public.academy_assert_question_bank(new.course_version_id);
  end if;
  return null;
end;
$$;

create constraint trigger academy_lessons_bank_insert
  after insert on public.academy_lessons deferrable initially deferred
  for each row when (new.template in ('knowledge_check', 'final_assessment'))
  execute function public.academy_check_question_bank();
create constraint trigger academy_lessons_bank_update
  after update on public.academy_lessons deferrable initially deferred
  for each row when (new.template in ('knowledge_check', 'final_assessment') or old.template in ('knowledge_check', 'final_assessment'))
  execute function public.academy_check_question_bank();
create constraint trigger academy_lessons_bank_delete
  after delete on public.academy_lessons deferrable initially deferred
  for each row when (old.template = 'final_assessment')
  execute function public.academy_check_question_bank();

-- 5. Publication checks. Step 1 adds no way to publish; these rules guard any later one.
create function public.academy_publication_blockers(p_organization_id uuid, p_version_id uuid)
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

create function public.academy_enforce_publication()
returns trigger language plpgsql set search_path = public, pg_temp as $$
declare
  v_blockers text[];
begin
  if tg_op = 'INSERT' then
    if new.status <> 'draft' then raise exception 'Academy course versions must be created as drafts'; end if;
    return new;
  end if;
  if old.status = 'draft' and new.status <> 'draft' then
    v_blockers := public.academy_publication_blockers(new.organization_id, new.id);
    if cardinality(v_blockers) > 0 then
      raise exception 'Academy course cannot be published: %', array_to_string(v_blockers, '; ');
    end if;
    perform public.academy_assert_question_bank(new.id);
  end if;
  return new;
end;
$$;

create trigger academy_course_versions_publication
  before insert or update on public.academy_course_versions
  for each row execute function public.academy_enforce_publication();

-- 6. Atomic, guarded draft changes.
create function public.academy_assert_admin(p_organization_id uuid, p_actor_user_id uuid)
returns void language plpgsql stable set search_path = public, pg_temp as $$
begin
  if p_organization_id is null or p_actor_user_id is null or not exists (
    select 1 from public.organization_members
    where user_id = p_actor_user_id
      and ((organization_id = p_organization_id and role in ('root', 'owner', 'admin')) or role = 'root')
  ) then
    raise exception 'Academy actor is not authorised for this organisation' using errcode = '42501';
  end if;
end;
$$;

-- p_changes = {
--   expected: { exact: bool, version_updated_at?, modules: [{id,title,summary,sort_order}], lessons: [{id,updated_at}] },
--   version:  { title, description, cover_media_id, cover_focal_x, cover_focal_y, category, audience,
--               estimated_duration_minutes, required, language } | null,
--   modules:  [{ id, op: 'add'|'update', title, summary, sort_order }],
--   lessons:  [{ id, op: 'add'|'update'|'replace'|'link'|'sync'|'delete', module_id, title, template, minutes, icon,
--                media_id, media_focal_x, media_focal_y, sort_order, content }],
--   audit:    [{ action, object_type, object_id, metadata }]
-- }
create function public.academy_write_draft(p_organization_id uuid, p_actor_user_id uuid, p_version_id uuid, p_changes jsonb, p_import boolean)
returns jsonb language plpgsql set search_path = public, pg_temp as $$
declare
  v_version public.academy_course_versions;
  v_expected jsonb := p_changes -> 'expected';
  v_modules jsonb := coalesce(p_changes -> 'modules', '[]'::jsonb);
  v_lessons jsonb := coalesce(p_changes -> 'lessons', '[]'::jsonb);
  v_audit jsonb := coalesce(p_changes -> 'audit', '[]'::jsonb);
  v_patch jsonb := p_changes -> 'version';
  v_old public.academy_lessons;
  r jsonb;
  v_op text;
  v_id uuid;
  v_total integer;
begin
  perform public.academy_assert_admin(p_organization_id, p_actor_user_id);
  if jsonb_typeof(v_expected -> 'modules') is distinct from 'array'
     or jsonb_typeof(v_expected -> 'lessons') is distinct from 'array'
     or jsonb_typeof(v_modules) <> 'array' or jsonb_typeof(v_lessons) <> 'array' or jsonb_typeof(v_audit) <> 'array' then
    raise exception 'Academy draft changes are malformed';
  end if;
  if jsonb_array_length(v_modules) > 200 or jsonb_array_length(v_lessons) > 1000 or jsonb_array_length(v_audit) > 20 then
    raise exception 'Too many Academy draft changes in one request';
  end if;

  select * into v_version from public.academy_course_versions
  where id = p_version_id and organization_id = p_organization_id for no key update;
  if not found then raise exception 'Academy course version was not found'; end if;
  if v_version.status <> 'draft' then raise exception 'Only draft versions can be changed' using errcode = 'PT409'; end if;

  -- Concurrency: everything the caller relied on must be unchanged.
  if v_expected ? 'version_updated_at' and (v_expected ->> 'version_updated_at')::timestamptz is distinct from v_version.updated_at then
    raise exception 'The course changed in another window' using errcode = 'PT409';
  end if;
  if exists (
    select 1 from jsonb_to_recordset(v_expected -> 'modules') e(id uuid, title text, summary text, sort_order integer)
    left join public.academy_modules m on m.id = e.id and m.course_version_id = p_version_id
    where m.id is null or m.title is distinct from e.title or m.summary is distinct from e.summary or m.sort_order is distinct from e.sort_order
  ) or exists (
    select 1 from jsonb_to_recordset(v_expected -> 'lessons') e(id uuid, updated_at timestamptz)
    left join public.academy_lessons l on l.id = e.id and l.course_version_id = p_version_id
    where l.id is null or l.updated_at is distinct from e.updated_at
  ) then
    raise exception 'The course changed in another window' using errcode = 'PT409';
  end if;
  if p_import or coalesce((v_expected ->> 'exact')::boolean, false) then
    if (select count(*) from public.academy_modules where course_version_id = p_version_id) <> jsonb_array_length(v_expected -> 'modules')
       or (select count(*) from public.academy_lessons where course_version_id = p_version_id) <> jsonb_array_length(v_expected -> 'lessons') then
      raise exception 'The course changed in another window' using errcode = 'PT409';
    end if;
  end if;

  for r in select value from jsonb_array_elements(v_modules) loop
    v_id := (r ->> 'id')::uuid;
    v_op := r ->> 'op';
    if v_op = 'add' then
      insert into public.academy_modules (id, organization_id, course_version_id, title, summary, sort_order)
      values (v_id, p_organization_id, p_version_id, r ->> 'title', coalesce(r ->> 'summary', ''), (r ->> 'sort_order')::integer);
    elsif v_op = 'update' then
      if not exists (select 1 from jsonb_array_elements(v_expected -> 'modules') e where (e ->> 'id')::uuid = v_id) then
        raise exception 'A module update needs its expected state';
      end if;
      update public.academy_modules
      set title = case when p_import then title else r ->> 'title' end,
          summary = coalesce(r ->> 'summary', ''),
          sort_order = case when p_import then sort_order else (r ->> 'sort_order')::integer end
      where id = v_id and course_version_id = p_version_id and organization_id = p_organization_id;
    else
      raise exception 'Unsupported module change';
    end if;
  end loop;

  for r in select value from jsonb_array_elements(v_lessons) loop
    v_id := (r ->> 'id')::uuid;
    v_op := coalesce(r ->> 'op', '');
    if (p_import and v_op not in ('add', 'replace', 'link', 'sync')) or (not p_import and v_op not in ('add', 'update', 'delete')) then
      raise exception 'Unsupported lesson change';
    end if;

    if v_op = 'add' then
      if p_import and r #>> '{content,meta,contentId}' is null then
        raise exception 'Imported lessons need a content ID';
      end if;
      insert into public.academy_lessons (id, organization_id, module_id, course_version_id, title, template, minutes, icon,
                                          media_id, media_focal_x, media_focal_y, sort_order, content)
      values (v_id, p_organization_id, (r ->> 'module_id')::uuid, p_version_id, r ->> 'title', r ->> 'template', (r ->> 'minutes')::integer,
              coalesce(r ->> 'icon', 'shield'), (r ->> 'media_id')::uuid, (r ->> 'media_focal_x')::smallint, (r ->> 'media_focal_y')::smallint,
              (r ->> 'sort_order')::integer, r -> 'content');
      continue;
    end if;

    if not exists (select 1 from jsonb_array_elements(v_expected -> 'lessons') e where (e ->> 'id')::uuid = v_id) then
      raise exception 'A lesson change needs its expected state';
    end if;
    select * into v_old from public.academy_lessons
    where id = v_id and course_version_id = p_version_id and organization_id = p_organization_id;

    if v_op = 'delete' then
      delete from public.academy_lessons where id = v_id;
      continue;
    end if;

    if p_import then
      if (r ->> 'module_id')::uuid is distinct from v_old.module_id or (r ->> 'sort_order')::integer is distinct from v_old.sort_order then
        raise exception 'Import cannot move existing lessons';
      end if;
      if v_old.media_id is not null and (r ->> 'media_id')::uuid is distinct from v_old.media_id then
        raise exception 'Import cannot replace a saved photograph';
      end if;
      if v_op = 'link' and v_old.content #>> '{meta,contentId}' is not null then
        raise exception 'This lesson is already linked';
      end if;
      if v_op in ('link', 'sync') and (
           r ->> 'title' is distinct from v_old.title or r ->> 'template' is distinct from v_old.template
           or (r ->> 'minutes')::integer is distinct from v_old.minutes or (r ->> 'media_id')::uuid is distinct from v_old.media_id
           or exists (
             select 1
             from jsonb_each((r -> 'content') - array['meta', 'practice', 'questions', 'questionRefs', 'assessment']) n
             full join jsonb_each(v_old.content - array['meta', 'practice', 'questions', 'questionRefs', 'assessment']) o on o.key = n.key
             where coalesce(nullif(nullif(n.value, 'null'::jsonb), '[]'::jsonb), 'null'::jsonb)
                   <> coalesce(nullif(nullif(o.value, 'null'::jsonb), '[]'::jsonb), 'null'::jsonb))) then
        raise exception 'Import cannot change existing lesson text without replacement';
      end if;
      if v_op = 'sync' and (r #> '{content,meta}') is distinct from (v_old.content -> 'meta') then
        raise exception 'Import cannot change existing lesson details without replacement';
      end if;
      -- Saved questions survive every import.
      if v_old.template = 'final_assessment' and exists (
        select 1 from jsonb_array_elements(v_old.content #> '{assessment,questions}') o
        where not exists (
          select 1 from jsonb_array_elements(coalesce(r #> '{content,assessment,questions}', '[]'::jsonb)) n
          where n ->> 'id' = o ->> 'id'
            and ((o ->> 'status' <> 'approved' and coalesce((o ->> 'version')::integer, 1) = 1)
                 or (n - array['practice', 'version', 'options', 'correctOptionId']) = (o - array['practice', 'version', 'options', 'correctOptionId']))
        )
      ) then
        raise exception 'Import cannot discard saved questions';
      end if;
    end if;

    update public.academy_lessons
    set module_id = (r ->> 'module_id')::uuid, title = r ->> 'title', template = r ->> 'template', minutes = (r ->> 'minutes')::integer,
        icon = coalesce(r ->> 'icon', 'shield'), media_id = (r ->> 'media_id')::uuid,
        media_focal_x = (r ->> 'media_focal_x')::smallint, media_focal_y = (r ->> 'media_focal_y')::smallint,
        sort_order = (r ->> 'sort_order')::integer, content = r -> 'content'
    where id = v_id;
  end loop;

  if jsonb_typeof(v_patch) = 'object' then
    if not (v_expected ? 'version_updated_at') then raise exception 'A course update needs its expected state'; end if;
    if not p_import then
      update public.academy_course_versions
      set title = v_patch ->> 'title', description = coalesce(v_patch ->> 'description', ''),
          cover_media_id = (v_patch ->> 'cover_media_id')::uuid,
          cover_focal_x = (v_patch ->> 'cover_focal_x')::smallint, cover_focal_y = (v_patch ->> 'cover_focal_y')::smallint,
          category = v_patch ->> 'category', audience = v_patch ->> 'audience',
          estimated_duration_minutes = (v_patch ->> 'estimated_duration_minutes')::integer,
          required = (v_patch ->> 'required')::boolean, language = v_patch ->> 'language',
          updated_at = greatest(clock_timestamp(), updated_at + interval '1 microsecond')
      where id = p_version_id;
    else
      update public.academy_course_versions
      set estimated_duration_minutes = (v_patch ->> 'estimated_duration_minutes')::integer,
          updated_at = greatest(clock_timestamp(), updated_at + interval '1 microsecond')
      where id = p_version_id;
    end if;
  end if;

  perform public.academy_assert_question_bank(p_version_id);

  insert into public.academy_audit (organization_id, actor_user_id, action, object_type, object_id, metadata)
  select p_organization_id, p_actor_user_id, a ->> 'action', a ->> 'object_type', (a ->> 'object_id')::uuid,
         coalesce(a -> 'metadata', '{}'::jsonb) || jsonb_build_object('actor', p_actor_user_id)
  from jsonb_array_elements(v_audit) a;

  select coalesce(sum(minutes), 0) into v_total from public.academy_lessons where course_version_id = p_version_id;
  return jsonb_build_object('version_id', p_version_id, 'modules', jsonb_array_length(v_modules),
                            'lessons', jsonb_array_length(v_lessons), 'duration', v_total);
end;
$$;

create function public.academy_save_draft(p_organization_id uuid, p_actor_user_id uuid, p_version_id uuid, p_changes jsonb)
returns jsonb language sql set search_path = public, pg_temp as $$
  select public.academy_write_draft(p_organization_id, p_actor_user_id, p_version_id, p_changes, false)
$$;

-- Repeating a request with the same key returns the first result and writes nothing.
create function public.academy_apply_import(
  p_organization_id uuid, p_actor_user_id uuid, p_version_id uuid,
  p_idempotency_key text, p_request_fingerprint text, p_changes jsonb, p_outcome jsonb
) returns jsonb language plpgsql set search_path = public, pg_temp as $$
declare
  v_command constant text := 'academy_apply_import';
  v_key text := btrim(coalesce(p_idempotency_key, ''));
  v_existing public.academy_command_idempotency;
  v_result jsonb;
begin
  perform public.academy_assert_admin(p_organization_id, p_actor_user_id);
  if char_length(v_key) not between 8 and 120 or coalesce(p_request_fingerprint, '') !~ '^[0-9a-f]{32}$' then
    raise exception 'Academy import needs a valid idempotency key and fingerprint';
  end if;

  perform pg_advisory_xact_lock(hashtext(v_command), hashtext(p_organization_id::text || v_key));
  select * into v_existing from public.academy_command_idempotency
  where organization_id = p_organization_id and command = v_command and idempotency_key = v_key;
  if found then
    if v_existing.request_fingerprint <> p_request_fingerprint or v_existing.result ->> 'version_id' <> p_version_id::text then
      raise exception 'Academy import idempotency key was reused with a different request' using errcode = 'PT409';
    end if;
    return v_existing.result || jsonb_build_object('replayed', true);
  end if;

  v_result := public.academy_write_draft(p_organization_id, p_actor_user_id, p_version_id, p_changes, true)
              || jsonb_build_object('replayed', false, 'outcome', coalesce(p_outcome, '[]'::jsonb));
  insert into public.academy_command_idempotency (organization_id, command, idempotency_key, request_fingerprint, result)
  values (p_organization_id, v_command, v_key, p_request_fingerprint, v_result);
  return v_result;
end;
$$;

-- 7. Access.
do $$
declare f text;
begin
  foreach f in array array[
    'public.academy_content_schema_version()',
    'public.academy_guard_draft_content()',
    'public.academy_assert_question_bank(uuid)',
    'public.academy_check_question_bank()',
    'public.academy_publication_blockers(uuid, uuid)',
    'public.academy_enforce_publication()',
    'public.academy_assert_admin(uuid, uuid)',
    'public.academy_write_draft(uuid, uuid, uuid, jsonb, boolean)',
    'public.academy_save_draft(uuid, uuid, uuid, jsonb)',
    'public.academy_apply_import(uuid, uuid, uuid, text, text, jsonb, jsonb)'
  ] loop
    execute 'revoke all on function ' || f || ' from public, anon, authenticated';
    execute 'grant execute on function ' || f || ' to service_role';
  end loop;
end;
$$;

notify pgrst, 'reload schema';
