-- PROPOSED ONLY. Do not execute without owner approval. Target after approval: VL NEW (ruskhucrvjvuuzwlboqn)
-- Adds atomic draft import, official exam attempts, certificates and badges.
-- Content import, editing and admin simulation already work without this migration.
-- The question bank and rules stay in the content of the final assessment lesson, so
-- publishing a course version freezes them. Renewal cycles reuse academy_enrolments.cycle_number.
-- Audit reuses the append-only academy_audit table.
-- No reminders, scheduled jobs, eligibility rules or verification service are created.
-- Access model matches 001: RLS on, no client grants, service_role only. The server
-- authenticates the caller and passes that caller's organisation and enrolment.

begin;
set local lock_timeout = '5s';

-- 1. One stable content ID per course version.
create unique index academy_lessons_content_id_uidx
  on public.academy_lessons (course_version_id, (content #>> '{meta,contentId}'))
  where content #>> '{meta,contentId}' is not null;

-- 2. Atomic import into a draft. All rows apply or none do.
-- p_modules: [{id,title,summary,sort_order,existing,previous_summary}]
-- p_lessons: [{id,module_id,title,template,minutes,icon,media_id,media_focal_x,media_focal_y,sort_order,content,expected_updated_at}]
create function public.academy_apply_import(
  p_organization_id uuid, p_actor_user_id uuid, p_version_id uuid,
  p_modules jsonb, p_lessons jsonb, p_metadata jsonb default '{}'::jsonb
) returns integer
language plpgsql set search_path = public, pg_temp as $$
declare
  v_status text;
  r jsonb;
  v_count integer := 0;
begin
  if p_actor_user_id is null then raise exception 'Academy import requires an administrator'; end if;
  select status into v_status from public.academy_course_versions
  where id = p_version_id and organization_id = p_organization_id for update;
  if v_status is distinct from 'draft' then raise exception 'Only draft versions accept imports'; end if;

  for r in select * from jsonb_array_elements(coalesce(p_modules, '[]'::jsonb)) loop
    if coalesce((r->>'existing')::boolean, false) then
      update public.academy_modules set summary = r->>'summary'
      where id = (r->>'id')::uuid and course_version_id = p_version_id and summary = r->>'previous_summary';
      if not found then raise exception 'A module changed during import'; end if;
    else
      insert into public.academy_modules (id, organization_id, course_version_id, title, summary, sort_order)
      values ((r->>'id')::uuid, p_organization_id, p_version_id, r->>'title', coalesce(r->>'summary', ''), (r->>'sort_order')::integer);
    end if;
  end loop;

  for r in select * from jsonb_array_elements(coalesce(p_lessons, '[]'::jsonb)) loop
    if r->>'expected_updated_at' is null then
      insert into public.academy_lessons (id, organization_id, module_id, course_version_id, title, template, minutes, icon, media_id, media_focal_x, media_focal_y, sort_order, content)
      values ((r->>'id')::uuid, p_organization_id, (r->>'module_id')::uuid, p_version_id, r->>'title', r->>'template', (r->>'minutes')::integer,
        coalesce(r->>'icon', 'shield'), (r->>'media_id')::uuid, (r->>'media_focal_x')::smallint, (r->>'media_focal_y')::smallint, (r->>'sort_order')::integer, r->'content');
    else
      update public.academy_lessons set title = r->>'title', template = r->>'template', minutes = (r->>'minutes')::integer,
        icon = coalesce(r->>'icon', 'shield'), media_id = (r->>'media_id')::uuid,
        media_focal_x = (r->>'media_focal_x')::smallint, media_focal_y = (r->>'media_focal_y')::smallint,
        content = r->'content', updated_at = clock_timestamp()
      where id = (r->>'id')::uuid and course_version_id = p_version_id and updated_at = (r->>'expected_updated_at')::timestamptz;
      if not found then raise exception 'A lesson changed during import'; end if;
    end if;
    v_count := v_count + 1;
  end loop;

  update public.academy_course_versions
  set estimated_duration_minutes = greatest(1, (select coalesce(sum(minutes), 0) from public.academy_lessons where course_version_id = p_version_id)),
      updated_at = clock_timestamp()
  where id = p_version_id;

  insert into public.academy_audit (organization_id, actor_user_id, action, object_type, object_id, metadata)
  values (p_organization_id, p_actor_user_id, 'programme.import', 'course_version', p_version_id,
          coalesce(p_metadata, '{}'::jsonb) || jsonb_build_object('lessons', v_count));
  return v_count;
end $$;

-- 3. Official attempts. `questions` holds the answer key and must never reach a learner client.
create table public.academy_attempts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  enrolment_id uuid not null,
  course_version_id uuid not null,
  attempt_number integer not null check (attempt_number >= 1),
  config jsonb not null,
  questions jsonb not null check (jsonb_typeof(questions) = 'array'),
  answers jsonb not null default '{}'::jsonb check (jsonb_typeof(answers) = 'object'),
  flagged jsonb not null default '[]'::jsonb check (jsonb_typeof(flagged) = 'array'),
  started_at timestamptz not null default now(),
  expires_at timestamptz not null,
  submitted_at timestamptz null,
  timed_out boolean not null default false,
  total integer not null check (total between 1 and 200),
  correct integer null,
  critical_failed integer null,
  passed boolean null,
  unique (enrolment_id, attempt_number),
  unique (id, organization_id),
  unique (id, enrolment_id),
  foreign key (enrolment_id, organization_id) references public.academy_enrolments(id, organization_id) on delete restrict,
  foreign key (enrolment_id, course_version_id) references public.academy_enrolments(id, course_version_id) on delete restrict,
  check (expires_at > started_at),
  check (total = jsonb_array_length(questions)),
  check ((submitted_at is null and correct is null and critical_failed is null and passed is null)
      or (submitted_at is not null and correct between 0 and total and critical_failed between 0 and total and passed is not null))
);
create unique index academy_attempts_open_uidx on public.academy_attempts (enrolment_id) where submitted_at is null;
create unique index academy_attempts_pass_uidx on public.academy_attempts (enrolment_id) where passed;
create index academy_attempts_org_idx on public.academy_attempts (organization_id, started_at desc);

-- 4. Certificates. Expiry is derived from expires_at.
create table public.academy_certificates (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  enrolment_id uuid not null,
  attempt_id uuid not null,
  reference text not null unique check (reference !~* '^sample'),
  learner_name text not null check (length(btrim(learner_name)) between 1 and 120),
  programme_title text not null,
  programme_version text not null,
  signatory_title text not null,
  cycle_number integer not null,
  completed_at timestamptz not null,
  issued_at timestamptz not null default now(),
  expires_at timestamptz null,
  status text not null default 'issued' check (status in ('issued', 'revoked', 'replaced')),
  replaces_id uuid null unique,
  status_reason text null,
  status_changed_at timestamptz null,
  unique (id, organization_id),
  foreign key (enrolment_id, organization_id) references public.academy_enrolments(id, organization_id) on delete restrict,
  foreign key (attempt_id, enrolment_id) references public.academy_attempts(id, enrolment_id) on delete restrict,
  foreign key (replaces_id, organization_id) references public.academy_certificates(id, organization_id) on delete restrict,
  check (expires_at is null or expires_at > completed_at),
  check ((status = 'issued') = (status_changed_at is null)),
  check (status = 'issued' or length(btrim(coalesce(status_reason, ''))) > 0)
);
create unique index academy_certificates_current_uidx on public.academy_certificates (enrolment_id) where status = 'issued';
create index academy_certificates_expiry_idx on public.academy_certificates (organization_id, expires_at) where status = 'issued';
create index academy_certificates_attempt_idx on public.academy_certificates (attempt_id, enrolment_id);

-- 5. Badges, tied to the verified enrolment that earned them.
create table public.academy_badge_awards (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  enrolment_id uuid not null,
  certificate_id uuid null,
  badge_key text not null check (badge_key in ('foundation-completed', 'academy-certified', 'years-1', 'years-2', 'years-3', 'years-5', 'years-7', 'years-10')),
  awarded_at timestamptz not null default now(),
  unique (enrolment_id, badge_key),
  foreign key (enrolment_id, organization_id) references public.academy_enrolments(id, organization_id) on delete restrict,
  foreign key (certificate_id, organization_id) references public.academy_certificates(id, organization_id) on delete restrict,
  check ((badge_key = 'foundation-completed') = (certificate_id is null))
);
create index academy_badge_awards_org_idx on public.academy_badge_awards (organization_id);
create index academy_badge_awards_cert_idx on public.academy_badge_awards (certificate_id, organization_id);

-- 6. History protection.
create function public.academy_protect_results() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if tg_op = 'DELETE' then raise exception 'Academy results cannot be deleted'; end if;
  if tg_table_name = 'academy_attempts' then
    if old.submitted_at is not null then raise exception 'Submitted Academy attempts are immutable'; end if;
    if (to_jsonb(new) - array['answers','flagged','submitted_at','timed_out','correct','critical_failed','passed'])
       <> (to_jsonb(old) - array['answers','flagged','submitted_at','timed_out','correct','critical_failed','passed']) then
      raise exception 'Academy attempt identity is immutable';
    end if;
  elsif tg_table_name = 'academy_certificates' then
    if old.status <> 'issued' or new.status = 'issued'
       or (to_jsonb(new) - array['status','status_reason','status_changed_at']) <> (to_jsonb(old) - array['status','status_reason','status_changed_at']) then
      raise exception 'Academy certificates can only be revoked or replaced once';
    end if;
  elsif tg_table_name = 'academy_badge_awards' then
    raise exception 'Academy badge awards are immutable';
  end if;
  return new;
end $$;

create function public.academy_check_badge() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if new.certificate_id is null then
    if not exists (select 1 from public.academy_enrolments where id = new.enrolment_id and status = 'completed') then
      raise exception 'This badge requires a completed enrolment';
    end if;
  elsif not exists (select 1 from public.academy_certificates c where c.id = new.certificate_id and c.enrolment_id = new.enrolment_id
                    and c.status = 'issued' and (c.expires_at is null or c.expires_at > now())) then
    raise exception 'This badge requires a valid certificate';
  end if;
  return new;
end $$;

-- 7. Exam commands. Locking the enrolment serialises concurrent calls.
create function public.academy_submit_attempt(p_organization_id uuid, p_enrolment_id uuid, p_attempt_id uuid)
returns public.academy_attempts
language plpgsql set search_path = public, pg_temp as $$
declare
  a public.academy_attempts;
  v_correct integer;
  v_critical integer;
  v_late boolean;
begin
  perform 1 from public.academy_enrolments where id = p_enrolment_id and organization_id = p_organization_id for update;
  select * into a from public.academy_attempts
  where id = p_attempt_id and enrolment_id = p_enrolment_id and organization_id = p_organization_id for update;
  if not found then raise exception 'Academy attempt not found'; end if;
  if a.submitted_at is not null then return a; end if; -- repeated submission returns the first result

  select count(*) filter (where a.answers->>(q->>'id') = q->>'correctOptionId'),
         count(*) filter (where (q->>'critical')::boolean and (a.answers->>(q->>'id')) is distinct from q->>'correctOptionId')
  into v_correct, v_critical from jsonb_array_elements(a.questions) q;
  v_late := clock_timestamp() >= a.expires_at;

  update public.academy_attempts set
    submitted_at = case when v_late then a.expires_at else clock_timestamp() end,
    timed_out = v_late, correct = v_correct, critical_failed = v_critical,
    passed = v_correct >= ceil(a.total * (a.config->>'passMarkPercent')::numeric / 100)
             and (v_critical = 0 or not coalesce((a.config->>'requireAllCritical')::boolean, true))
  where id = a.id returning * into a;
  return a;
end $$;

-- The server chooses the question IDs and option order: [{"id": "...", "options": ["..."]}].
-- Content, answer keys and rules are read from the frozen course version.
create function public.academy_start_attempt(p_organization_id uuid, p_enrolment_id uuid, p_selection jsonb)
returns public.academy_attempts
language plpgsql set search_path = public, pg_temp as $$
declare
  e public.academy_enrolments;
  a public.academy_attempts;
  v_bank jsonb;
  v_config jsonb;
  v_questions jsonb;
  v_used integer;
  v_last timestamptz;
begin
  select * into e from public.academy_enrolments where id = p_enrolment_id and organization_id = p_organization_id for update;
  if not found then raise exception 'Academy enrolment not found'; end if;

  select * into a from public.academy_attempts where enrolment_id = e.id and submitted_at is null;
  if found then
    if clock_timestamp() < a.expires_at then return a; end if; -- resume an interrupted attempt
    perform public.academy_submit_attempt(p_organization_id, e.id, a.id);
  end if;

  if e.status not in ('active', 'completed') then raise exception 'This enrolment cannot take the assessment'; end if;
  if not public.academy_version_is_frozen(e.course_version_id) then raise exception 'Assessments require a published course'; end if;
  if exists (select 1 from public.academy_lessons l where l.course_version_id = e.course_version_id
             and coalesce(l.content->>'storedTemplate', l.template) not in ('final_assessment', 'certificate_presentation')
             and not exists (select 1 from public.academy_lesson_progress p where p.enrolment_id = e.id and p.lesson_id = l.id and p.status = 'completed')) then
    raise exception 'Complete every lesson before the assessment';
  end if;

  select content->'assessment' into v_bank from public.academy_lessons
  where course_version_id = e.course_version_id and content->>'storedTemplate' = 'final_assessment';
  if v_bank is null then raise exception 'This course has no assessment'; end if;
  v_config := v_bank->'config';

  if exists (select 1 from public.academy_attempts where enrolment_id = e.id and passed) then raise exception 'Assessment already passed'; end if;
  select count(*), max(submitted_at) into v_used, v_last from public.academy_attempts where enrolment_id = e.id;
  if v_used >= (v_config->>'maxAttempts')::integer then raise exception 'No attempts remaining'; end if;
  if v_last is not null and clock_timestamp() < v_last + make_interval(hours => (v_config->>'retryDelayHours')::integer) then
    raise exception 'The retry waiting period has not ended';
  end if;

  select jsonb_agg(q || jsonb_build_object('options', (
           select jsonb_agg(o order by coalesce(array_position(array(select jsonb_array_elements_text(s->'options')), o->>'id'), 99), n)
           from jsonb_array_elements(q->'options') with ordinality as x(o, n))) order by pos)
  into v_questions
  from jsonb_array_elements(p_selection) with ordinality as sel(s, pos)
  join jsonb_array_elements(v_bank->'questions') q on q->>'id' = s->>'id'
  where q->>'status' = 'approved' and not coalesce((q->>'practice')::boolean, false);

  if coalesce(jsonb_array_length(v_questions), 0) <> (v_config->>'questionCount')::integer
     or (select count(distinct q->>'id') from jsonb_array_elements(v_questions) q) <> jsonb_array_length(v_questions)
     or (select count(*) from jsonb_array_elements(v_questions) q where (q->>'critical')::boolean) < (v_config->>'criticalCount')::integer then
    raise exception 'The question selection does not meet the assessment rules';
  end if;

  insert into public.academy_attempts (organization_id, enrolment_id, course_version_id, attempt_number, config, questions, started_at, expires_at, total)
  values (p_organization_id, e.id, e.course_version_id, v_used + 1, v_config, v_questions, clock_timestamp(),
          clock_timestamp() + make_interval(mins => (v_config->>'timeLimitMinutes')::integer), jsonb_array_length(v_questions))
  returning * into a;
  return a;
end $$;

create function public.academy_answer_attempt(p_organization_id uuid, p_enrolment_id uuid, p_attempt_id uuid,
  p_question_id text, p_option_id text default null, p_flagged boolean default null)
returns void
language plpgsql set search_path = public, pg_temp as $$
declare
  a public.academy_attempts;
  q jsonb;
begin
  select * into a from public.academy_attempts
  where id = p_attempt_id and enrolment_id = p_enrolment_id and organization_id = p_organization_id for update;
  if not found then raise exception 'Academy attempt not found'; end if;
  if a.submitted_at is not null or clock_timestamp() >= a.expires_at then raise exception 'This attempt has ended'; end if;
  select x into q from jsonb_array_elements(a.questions) x where x->>'id' = p_question_id;
  if q is null then raise exception 'Unknown question'; end if;
  if p_option_id is not null and not exists (select 1 from jsonb_array_elements(q->'options') o where o->>'id' = p_option_id) then
    raise exception 'Unknown answer';
  end if;
  update public.academy_attempts set
    answers = case when p_option_id is null then answers else answers || jsonb_build_object(p_question_id, p_option_id) end,
    flagged = case when p_flagged is null then flagged when p_flagged then (flagged - p_question_id) || to_jsonb(p_question_id) else flagged - p_question_id end
  where id = a.id;
end $$;

-- 8. Certificate commands.
create function public.academy_issue_certificate(p_organization_id uuid, p_actor_user_id uuid, p_enrolment_id uuid, p_reference text, p_learner_name text)
returns public.academy_certificates
language plpgsql set search_path = public, pg_temp as $$
declare
  e public.academy_enrolments;
  a public.academy_attempts;
  c public.academy_certificates;
  s jsonb;
begin
  select * into e from public.academy_enrolments where id = p_enrolment_id and organization_id = p_organization_id for update;
  if not found then raise exception 'Academy enrolment not found'; end if;
  select * into c from public.academy_certificates where enrolment_id = e.id order by issued_at desc limit 1;
  if found then return c; end if; -- one issuance per cycle; later changes go through replacement
  select * into a from public.academy_attempts where enrolment_id = e.id and passed;
  if not found then raise exception 'A passed assessment is required'; end if;
  select content->'certificate' into s from public.academy_lessons
  where course_version_id = e.course_version_id and content->>'storedTemplate' = 'certificate_presentation';
  if not coalesce((s->>'approved')::boolean, false) then raise exception 'The certificate is not approved'; end if;

  insert into public.academy_certificates (organization_id, enrolment_id, attempt_id, reference, learner_name, programme_title, programme_version, signatory_title, cycle_number, completed_at, expires_at)
  values (p_organization_id, e.id, a.id, p_reference, btrim(p_learner_name), s->>'programmeTitle', s->>'programmeVersion', s->>'signatoryTitle', e.cycle_number, a.submitted_at,
          case when (s->>'validityMonths')::integer > 0 then a.submitted_at + make_interval(months => (s->>'validityMonths')::integer) end)
  returning * into c;
  insert into public.academy_audit (organization_id, actor_user_id, action, object_type, object_id, metadata)
  values (p_organization_id, p_actor_user_id, 'certificate.issued', 'certificate', c.id, jsonb_build_object('reference', c.reference));
  return c;
end $$;

-- With a new reference the certificate is replaced, keeping its dates. Without one it is revoked.
create function public.academy_change_certificate(p_organization_id uuid, p_actor_user_id uuid, p_certificate_id uuid, p_reason text,
  p_new_reference text default null, p_new_name text default null)
returns public.academy_certificates
language plpgsql set search_path = public, pg_temp as $$
declare
  c public.academy_certificates;
  n public.academy_certificates;
  v_status text := case when p_new_reference is null then 'revoked' else 'replaced' end;
begin
  if p_actor_user_id is null or length(btrim(coalesce(p_reason, ''))) = 0 then raise exception 'An administrator and a reason are required'; end if;
  update public.academy_certificates set status = v_status, status_reason = btrim(p_reason), status_changed_at = clock_timestamp()
  where id = p_certificate_id and organization_id = p_organization_id and status = 'issued' returning * into c;
  if not found then raise exception 'Only an issued certificate can be changed'; end if;
  if v_status = 'replaced' then
    insert into public.academy_certificates (organization_id, enrolment_id, attempt_id, reference, learner_name, programme_title, programme_version, signatory_title, cycle_number, completed_at, issued_at, expires_at, replaces_id)
    values (c.organization_id, c.enrolment_id, c.attempt_id, p_new_reference, btrim(p_new_name), c.programme_title, c.programme_version, c.signatory_title, c.cycle_number, c.completed_at, clock_timestamp(), c.expires_at, c.id)
    returning * into n;
  end if;
  insert into public.academy_audit (organization_id, actor_user_id, action, object_type, object_id, metadata)
  values (p_organization_id, p_actor_user_id, 'certificate.' || v_status, 'certificate', c.id,
          jsonb_build_object('reason', btrim(p_reason), 'reference', c.reference, 'replaced_by', n.reference));
  if v_status = 'replaced' then return n; end if;
  return c;
end $$;

-- 9. Access. Attempts and certificates change only through the commands above.
do $$
declare t text; f regprocedure;
begin
  foreach t in array array['academy_attempts', 'academy_certificates', 'academy_badge_awards'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for all to anon, authenticated using (false) with check (false)', t || '_deny_client', t);
    execute format('revoke all on table public.%I from public, anon, authenticated, service_role', t);
    execute format('grant select on table public.%I to service_role', t);
    execute format('create trigger %I before update or delete on public.%I for each row execute function public.academy_protect_results()', t || '_protect', t);
    execute format('create trigger %I before truncate on public.%I for each statement execute function public.academy_forbid_truncate()', t || '_no_truncate', t);
  end loop;
  for f in select oid::regprocedure from pg_proc where pronamespace = 'public'::regnamespace and proname in
    ('academy_apply_import', 'academy_protect_results', 'academy_check_badge', 'academy_submit_attempt', 'academy_start_attempt',
     'academy_answer_attempt', 'academy_issue_certificate', 'academy_change_certificate') loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

grant insert on table public.academy_badge_awards to service_role;
create trigger academy_badge_awards_check before insert on public.academy_badge_awards
  for each row execute function public.academy_check_badge();

-- Commands run as their owner so that direct writes stay closed. Each one filters by organisation.
alter function public.academy_submit_attempt(uuid, uuid, uuid) security definer;
alter function public.academy_start_attempt(uuid, uuid, jsonb) security definer;
alter function public.academy_answer_attempt(uuid, uuid, uuid, text, text, boolean) security definer;
alter function public.academy_issue_certificate(uuid, uuid, uuid, text, text) security definer;
alter function public.academy_change_certificate(uuid, uuid, uuid, text, text, text) security definer;

commit;
