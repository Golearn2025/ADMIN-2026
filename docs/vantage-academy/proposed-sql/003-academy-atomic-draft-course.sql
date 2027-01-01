-- PROPOSED ONLY. Do not execute against VL NEW or any live project.
-- Do not copy into supabase/migrations/ without owner approval.
-- Do not register in supabase_migrations.schema_migrations.
-- Incremental Academy migration after applied foundation 20270101132426 /
-- academy_foundation_phase_2a_3. Does not alter that migration.
-- Does not ALTER organizations, organization_members, drivers or other
-- existing production tables.
-- Does not create the Chauffeur Foundation course.
-- Does not publish, enrol, or write learning progress.
--
-- Purpose: reusable PostgreSQL RPC that atomically creates a draft course,
-- its initial draft version, ordered modules, optional initial lessons and
-- one audit event, inside the caller transaction.
--
-- Proposed version after approval: 20270101190000
-- Proposed name: academy_atomic_draft_course

begin;

create table public.academy_command_idempotency (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  command text not null,
  idempotency_key text not null,
  request_fingerprint text not null,
  result jsonb not null,
  created_at timestamptz not null default now(),
  unique (organization_id, command, idempotency_key),
  unique (id, organization_id),
  check (char_length(btrim(command)) between 3 and 80),
  check (char_length(btrim(idempotency_key)) between 8 and 120),
  check (char_length(request_fingerprint) = 32)
);

create index academy_command_idempotency_org_idx
  on public.academy_command_idempotency (organization_id, created_at desc);

create trigger academy_command_idempotency_no_truncate
  before truncate on public.academy_command_idempotency
  for each statement execute function public.academy_forbid_truncate();

create trigger academy_command_idempotency_append_only
  before update or delete on public.academy_command_idempotency
  for each row execute function public.academy_protect_audit();

alter table public.academy_command_idempotency enable row level security;

create policy academy_command_idempotency_deny_client
  on public.academy_command_idempotency
  for all to anon, authenticated
  using (false)
  with check (false);

revoke all on table public.academy_command_idempotency from public, anon, authenticated, service_role;
grant select, insert on table public.academy_command_idempotency to service_role;

create or replace function public.academy_create_draft_course(
  p_organization_id uuid,
  p_actor_user_id uuid,
  p_idempotency_key text,
  p_code text,
  p_title text,
  p_description text,
  p_cover_media_id uuid,
  p_category text,
  p_audience text,
  p_estimated_duration_minutes integer,
  p_required boolean,
  p_language text,
  p_modules jsonb
)
returns jsonb
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_command constant text := 'academy_create_draft_course';
  v_key text;
  v_code text;
  v_title text;
  v_description text;
  v_category text;
  v_audience text;
  v_language text;
  v_fingerprint text;
  v_existing public.academy_command_idempotency;
  v_course_id uuid;
  v_version_id uuid;
  v_module jsonb;
  v_lesson jsonb;
  v_module_id uuid;
  v_lesson_id uuid;
  v_module_ids uuid[] := '{}';
  v_lesson_ids uuid[] := '{}';
  v_module_index integer;
  v_lesson_index integer;
  v_module_title text;
  v_module_summary text;
  v_lesson_title text;
  v_lesson_template text;
  v_lesson_minutes integer;
  v_lesson_icon text;
  v_lesson_media uuid;
  v_lesson_content jsonb;
  v_next_index integer;
  v_result jsonb;
  v_actor_allowed boolean;
begin
  if p_organization_id is null or p_actor_user_id is null then
    raise exception 'Academy draft course requires organisation and actor identities';
  end if;

  if not exists (
    select 1 from public.organizations where id = p_organization_id
  ) then
    raise exception 'Academy draft course organisation was not found';
  end if;

  select exists (
    select 1
    from public.organization_members
    where organization_id = p_organization_id
      and user_id = p_actor_user_id
      and role in ('root', 'owner', 'admin')
  ) or exists (
    select 1
    from public.organization_members
    where user_id = p_actor_user_id
      and role = 'root'
  )
  into v_actor_allowed;

  if not v_actor_allowed then
    raise exception 'Academy draft course actor is not authorised for this organisation';
  end if;

  v_key := btrim(coalesce(p_idempotency_key, ''));
  if char_length(v_key) < 8 or char_length(v_key) > 120 then
    raise exception 'Academy draft course idempotency key must contain 8 to 120 characters';
  end if;

  v_title := btrim(coalesce(p_title, ''));
  if char_length(v_title) < 3 or char_length(v_title) > 120 then
    raise exception 'Academy draft course title must contain 3 to 120 characters';
  end if;

  v_description := btrim(coalesce(p_description, ''));
  if char_length(v_description) > 2000 then
    raise exception 'Academy draft course description must stay under 2000 characters';
  end if;

  v_category := btrim(coalesce(p_category, ''));
  if v_category = '' then
    raise exception 'Academy draft course category is required';
  end if;

  v_audience := btrim(coalesce(p_audience, ''));
  if v_audience not in ('vl_chauffeur', 'partner_chauffeur', 'external_learner') then
    raise exception 'Academy draft course audience is not supported';
  end if;

  v_language := btrim(coalesce(p_language, ''));
  if v_language is distinct from 'en-GB' then
    raise exception 'Academy draft course language is not supported';
  end if;

  if p_estimated_duration_minutes is null
     or p_estimated_duration_minutes < 1
     or p_estimated_duration_minutes > 1440 then
    raise exception 'Academy draft course duration must be between 1 and 1440 minutes';
  end if;

  if p_required is null then
    raise exception 'Academy draft course required flag is required';
  end if;

  if p_modules is null or jsonb_typeof(p_modules) is distinct from 'array' or jsonb_array_length(p_modules) < 1 then
    raise exception 'Academy draft course requires at least one ordered module';
  end if;

  if p_cover_media_id is not null and not exists (
    select 1
    from public.academy_media
    where id = p_cover_media_id
      and organization_id = p_organization_id
  ) then
    raise exception 'Academy draft course cover media must belong to the same organisation';
  end if;

  v_fingerprint := md5(
    jsonb_build_object(
      'code', nullif(btrim(coalesce(p_code, '')), ''),
      'title', v_title,
      'description', v_description,
      'cover_media_id', p_cover_media_id,
      'category', v_category,
      'audience', v_audience,
      'estimated_duration_minutes', p_estimated_duration_minutes,
      'required', p_required,
      'language', v_language,
      'modules', p_modules
    )::text
  );

  -- Serialise draft-course creation per organisation so generated codes and
  -- idempotent retries cannot race.
  perform pg_advisory_xact_lock(
    hashtext('academy_create_draft_course'),
    hashtext(p_organization_id::text)
  );

  select *
    into v_existing
  from public.academy_command_idempotency
  where organization_id = p_organization_id
    and command = v_command
    and idempotency_key = v_key;

  if found then
    if v_existing.request_fingerprint is distinct from v_fingerprint then
      raise exception 'Academy draft course idempotency key was reused with a different payload';
    end if;
    return v_existing.result || jsonb_build_object('replayed', true);
  end if;

  v_code := nullif(btrim(coalesce(p_code, '')), '');
  if v_code is null then
    select coalesce(max(substring(code from 7)::integer), 0) + 1
      into v_next_index
    from public.academy_courses
    where organization_id = p_organization_id
      and code ~ '^VL-AC-[0-9]+$';

    loop
      v_code := 'VL-AC-' || lpad(v_next_index::text, 3, '0');
      exit when not exists (
        select 1
        from public.academy_courses
        where organization_id = p_organization_id
          and code = v_code
      );
      v_next_index := v_next_index + 1;
    end loop;
  elsif v_code !~ '^[A-Z0-9][A-Z0-9-]{1,38}$' then
    raise exception 'Academy draft course code is invalid';
  elsif exists (
    select 1
    from public.academy_courses
    where organization_id = p_organization_id
      and code = v_code
  ) then
    raise exception 'Academy draft course code already exists in this organisation';
  end if;

  insert into public.academy_courses (
    organization_id,
    code,
    status,
    created_by
  ) values (
    p_organization_id,
    v_code,
    'draft',
    p_actor_user_id
  )
  returning id into v_course_id;

  insert into public.academy_course_versions (
    organization_id,
    course_id,
    version_number,
    status,
    title,
    description,
    cover_media_id,
    category,
    audience,
    estimated_duration_minutes,
    required,
    language,
    created_by
  ) values (
    p_organization_id,
    v_course_id,
    1,
    'draft',
    v_title,
    v_description,
    p_cover_media_id,
    v_category,
    v_audience,
    p_estimated_duration_minutes,
    p_required,
    v_language,
    p_actor_user_id
  )
  returning id into v_version_id;

  update public.academy_courses
  set current_draft_version_id = v_version_id,
      updated_at = now()
  where id = v_course_id
    and organization_id = p_organization_id;

  if not found then
    raise exception 'Academy draft course pointer could not be set';
  end if;

  for v_module, v_module_index in
    select value, ordinality
    from jsonb_array_elements(p_modules) with ordinality
  loop
    if jsonb_typeof(v_module) is distinct from 'object' then
      raise exception 'Academy draft course modules must be objects';
    end if;

    v_module_title := btrim(coalesce(v_module ->> 'title', ''));
    v_module_summary := btrim(coalesce(v_module ->> 'summary', ''));
    if char_length(v_module_title) < 2 or char_length(v_module_title) > 120 then
      raise exception 'Academy draft course module title must contain 2 to 120 characters';
    end if;

    if v_module ? 'sort_order'
       and (v_module ->> 'sort_order')::integer is distinct from v_module_index then
      raise exception 'Academy draft course module order must match the payload sequence';
    end if;

    insert into public.academy_modules (
      organization_id,
      course_version_id,
      title,
      summary,
      sort_order
    ) values (
      p_organization_id,
      v_version_id,
      v_module_title,
      v_module_summary,
      v_module_index
    )
    returning id into v_module_id;

    v_module_ids := array_append(v_module_ids, v_module_id);

    if v_module ? 'lessons' then
      if jsonb_typeof(v_module -> 'lessons') is distinct from 'array' then
        raise exception 'Academy draft course module lessons must be an array';
      end if;

      for v_lesson, v_lesson_index in
        select value, ordinality
        from jsonb_array_elements(v_module -> 'lessons') with ordinality
      loop
        if jsonb_typeof(v_lesson) is distinct from 'object' then
          raise exception 'Academy draft course lessons must be objects';
        end if;

        v_lesson_title := btrim(coalesce(v_lesson ->> 'title', ''));
        v_lesson_template := btrim(coalesce(v_lesson ->> 'template', ''));
        v_lesson_minutes := coalesce((v_lesson ->> 'minutes')::integer, 0);
        v_lesson_icon := nullif(btrim(coalesce(v_lesson ->> 'icon', '')), '');
        v_lesson_media := nullif(v_lesson ->> 'media_id', '')::uuid;
        v_lesson_content := coalesce(v_lesson -> 'content', '{}'::jsonb);

        if char_length(v_lesson_title) < 2 or char_length(v_lesson_title) > 120 then
          raise exception 'Academy draft course lesson title must contain 2 to 120 characters';
        end if;
        if v_lesson_template not in (
          'text',
          'image',
          'do_dont',
          'interactive_scenario',
          'conversation_simulation',
          'interactive_checklist',
          'process_timeline',
          'rules_policy',
          'knowledge_check'
        ) then
          raise exception 'Academy draft course lesson template is not supported';
        end if;
        if v_lesson_minutes < 1 then
          raise exception 'Academy draft course lesson duration must be at least 1 minute';
        end if;
        if v_lesson_media is not null and not exists (
          select 1
          from public.academy_media
          where id = v_lesson_media
            and organization_id = p_organization_id
        ) then
          raise exception 'Academy draft course lesson media must belong to the same organisation';
        end if;
        if v_lesson ? 'sort_order'
           and (v_lesson ->> 'sort_order')::integer is distinct from v_lesson_index then
          raise exception 'Academy draft course lesson order must match the payload sequence';
        end if;

        insert into public.academy_lessons (
          organization_id,
          module_id,
          course_version_id,
          title,
          template,
          minutes,
          icon,
          media_id,
          sort_order,
          content
        ) values (
          p_organization_id,
          v_module_id,
          v_version_id,
          v_lesson_title,
          v_lesson_template,
          v_lesson_minutes,
          coalesce(v_lesson_icon, 'shield'),
          v_lesson_media,
          v_lesson_index,
          v_lesson_content
        )
        returning id into v_lesson_id;

        v_lesson_ids := array_append(v_lesson_ids, v_lesson_id);
      end loop;
    end if;
  end loop;

  insert into public.academy_audit (
    organization_id,
    actor_user_id,
    action,
    object_type,
    object_id,
    metadata
  ) values (
    p_organization_id,
    p_actor_user_id,
    'course.create',
    'course',
    v_course_id,
    jsonb_build_object(
      'code', v_code,
      'version_id', v_version_id,
      'module_count', coalesce(array_length(v_module_ids, 1), 0),
      'lesson_count', coalesce(array_length(v_lesson_ids, 1), 0),
      'idempotency_key', v_key,
      'status', 'draft'
    )
  );

  v_result := jsonb_build_object(
    'replayed', false,
    'course_id', v_course_id,
    'version_id', v_version_id,
    'code', v_code,
    'status', 'draft',
    'title', v_title,
    'module_ids', to_jsonb(v_module_ids),
    'lesson_ids', to_jsonb(v_lesson_ids)
  );

  insert into public.academy_command_idempotency (
    organization_id,
    command,
    idempotency_key,
    request_fingerprint,
    result
  ) values (
    p_organization_id,
    v_command,
    v_key,
    v_fingerprint,
    v_result
  );

  return v_result;
end;
$$;

revoke all on function public.academy_create_draft_course(
  uuid, uuid, text, text, text, text, uuid, text, text, integer, boolean, text, jsonb
) from public, anon, authenticated;

grant execute on function public.academy_create_draft_course(
  uuid, uuid, text, text, text, text, uuid, text, text, integer, boolean, text, jsonb
) to service_role;

commit;
