-- Chauffeur Professional Profile — Phase 1
-- LOCAL MIGRATION FILE ONLY. Do not apply to production from this task.
-- Canonical driver key: public.drivers.id
-- Public/anonymous roles receive no table access.

begin;

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Versions
-- ---------------------------------------------------------------------------
create table if not exists public.chauffeur_questionnaire_versions (
  id uuid primary key default gen_random_uuid(),
  version_code text not null unique,
  title text not null,
  schema jsonb not null default '{}'::jsonb,
  is_active boolean not null default false,
  published_at timestamptz,
  created_at timestamptz not null default now()
);

insert into public.chauffeur_questionnaire_versions (version_code, title, schema, is_active, published_at)
values (
  'v1',
  'Chauffeur Professional Profile',
  '{"phase":1,"questions":[]}'::jsonb,
  true,
  now()
)
on conflict (version_code) do nothing;

-- ---------------------------------------------------------------------------
-- Profile header: one row per driver
-- ---------------------------------------------------------------------------
create table if not exists public.chauffeur_profiles (
  id uuid primary key default gen_random_uuid(),
  driver_id uuid not null unique references public.drivers(id),
  organization_id uuid not null references public.organizations(id),
  current_cycle_id uuid,
  current_status text not null default 'NOT_STARTED'
    check (current_status in ('NOT_STARTED', 'IN_PROGRESS', 'SUBMITTED', 'REVIEWED', 'REOPENED')),
  completion_pct numeric(5,2) not null default 0
    check (completion_pct >= 0 and completion_pct <= 100),
  last_submitted_at timestamptz,
  last_reviewed_at timestamptz,
  last_reviewed_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_chauffeur_profiles_org_status
  on public.chauffeur_profiles (organization_id, current_status);

-- ---------------------------------------------------------------------------
-- Submission cycles: reopen creates a new cycle and preserves history
-- ---------------------------------------------------------------------------
create table if not exists public.chauffeur_submission_cycles (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.chauffeur_profiles(id),
  driver_id uuid not null references public.drivers(id),
  cycle_number integer not null check (cycle_number >= 1),
  questionnaire_version_id uuid not null references public.chauffeur_questionnaire_versions(id),
  status text not null default 'NOT_STARTED'
    check (status in ('NOT_STARTED', 'IN_PROGRESS', 'SUBMITTED', 'REVIEWED', 'REOPENED')),
  opened_at timestamptz not null default now(),
  submitted_at timestamptz,
  reviewed_at timestamptz,
  reviewed_by uuid,
  reopened_at timestamptz,
  reopened_by uuid,
  reopen_reason text,
  locked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (profile_id, cycle_number)
);

create unique index if not exists uq_chauffeur_one_open_cycle
  on public.chauffeur_submission_cycles (driver_id)
  where status in ('NOT_STARTED', 'IN_PROGRESS', 'REOPENED');

create index if not exists idx_chauffeur_cycles_driver
  on public.chauffeur_submission_cycles (driver_id, cycle_number desc);

alter table public.chauffeur_profiles
  drop constraint if exists chauffeur_profiles_current_cycle_id_fkey;
alter table public.chauffeur_profiles
  add constraint chauffeur_profiles_current_cycle_id_fkey
  foreign key (current_cycle_id) references public.chauffeur_submission_cycles(id);

-- ---------------------------------------------------------------------------
-- Restricted public sessions (opaque token stored hashed)
-- ---------------------------------------------------------------------------
create table if not exists public.chauffeur_questionnaire_sessions (
  id uuid primary key default gen_random_uuid(),
  driver_id uuid not null references public.drivers(id),
  cycle_id uuid not null references public.chauffeur_submission_cycles(id),
  token_hash text not null unique,
  expires_at timestamptz not null,
  invalidated_at timestamptz,
  created_ip_hash text,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

create index if not exists idx_chauffeur_sessions_cycle
  on public.chauffeur_questionnaire_sessions (cycle_id)
  where invalidated_at is null;

-- ---------------------------------------------------------------------------
-- Drafts bound to a live session + cycle. Not readable by email lookup.
-- ---------------------------------------------------------------------------
create table if not exists public.chauffeur_questionnaire_drafts (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null unique references public.chauffeur_questionnaire_sessions(id),
  cycle_id uuid not null references public.chauffeur_submission_cycles(id),
  driver_id uuid not null references public.drivers(id),
  answers jsonb not null default '{}'::jsonb,
  completion_pct numeric(5,2) not null default 0
    check (completion_pct >= 0 and completion_pct <= 100),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Immutable submissions
-- ---------------------------------------------------------------------------
create table if not exists public.chauffeur_submissions (
  id uuid primary key default gen_random_uuid(),
  cycle_id uuid not null unique references public.chauffeur_submission_cycles(id),
  profile_id uuid not null references public.chauffeur_profiles(id),
  driver_id uuid not null references public.drivers(id),
  questionnaire_version_id uuid not null references public.chauffeur_questionnaire_versions(id),
  answers jsonb not null,
  completion_pct numeric(5,2) not null default 0,
  submitted_at timestamptz not null default now(),
  idempotency_key text not null,
  unique (driver_id, idempotency_key)
);

create index if not exists idx_chauffeur_submissions_driver
  on public.chauffeur_submissions (driver_id, submitted_at desc);

-- Structured projections for future filtering. Phase 2 will populate them.
create table if not exists public.chauffeur_profile_languages (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.chauffeur_submissions(id),
  driver_id uuid not null references public.drivers(id),
  language_code text not null,
  proficiency text,
  unique (submission_id, language_code)
);

create table if not exists public.chauffeur_profile_location_scores (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.chauffeur_submissions(id),
  driver_id uuid not null references public.drivers(id),
  area_code text not null,
  score smallint not null check (score between 1 and 5),
  unique (submission_id, area_code)
);

create table if not exists public.chauffeur_commercial_rates (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.chauffeur_submissions(id),
  driver_id uuid not null references public.drivers(id),
  vehicle_category_id text references public.vehicle_categories(id),
  rate_type text not null,
  amount_gbp numeric(10,2) check (amount_gbp is null or amount_gbp >= 0),
  vat_registered boolean,
  unique (submission_id, vehicle_category_id, rate_type)
);

-- Internal scores: never granted to anon/authenticated.
create table if not exists public.chauffeur_score_versions (
  id uuid primary key default gen_random_uuid(),
  version_code text not null unique,
  weights jsonb not null default '{}'::jsonb,
  is_active boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.chauffeur_internal_scores (
  id uuid primary key default gen_random_uuid(),
  driver_id uuid not null references public.drivers(id),
  submission_id uuid references public.chauffeur_submissions(id),
  score_version_id uuid not null references public.chauffeur_score_versions(id),
  score_code text not null,
  score_value numeric(6,2),
  evidence_level text not null default 'self_declared'
    check (evidence_level in ('self_declared', 'verified', 'mixed')),
  calculated_at timestamptz not null default now(),
  unique (driver_id, submission_id, score_version_id, score_code)
);

create table if not exists public.chauffeur_admin_notes (
  id uuid primary key default gen_random_uuid(),
  driver_id uuid not null references public.drivers(id),
  cycle_id uuid references public.chauffeur_submission_cycles(id),
  note text not null,
  created_by uuid not null,
  created_at timestamptz not null default now()
);

create table if not exists public.chauffeur_reopen_history (
  id uuid primary key default gen_random_uuid(),
  driver_id uuid not null references public.drivers(id),
  previous_cycle_id uuid not null references public.chauffeur_submission_cycles(id),
  new_cycle_id uuid not null references public.chauffeur_submission_cycles(id),
  reopened_by uuid not null,
  reason text,
  created_at timestamptz not null default now()
);

create table if not exists public.chauffeur_profile_audit (
  id uuid primary key default gen_random_uuid(),
  driver_id uuid references public.drivers(id),
  cycle_id uuid,
  actor_type text not null check (actor_type in ('public_session', 'admin', 'system')),
  actor_id uuid,
  action text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_chauffeur_audit_driver
  on public.chauffeur_profile_audit (driver_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Transactional submit
-- ---------------------------------------------------------------------------
create or replace function public.chauffeur_submit_questionnaire(
  p_token_hash text,
  p_answers jsonb,
  p_idempotency_key text,
  p_completion_pct numeric default 0
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_session public.chauffeur_questionnaire_sessions%rowtype;
  v_cycle public.chauffeur_submission_cycles%rowtype;
  v_submission_id uuid;
begin
  if p_token_hash is null or p_idempotency_key is null then
    raise exception 'invalid_session';
  end if;

  select * into v_session
  from public.chauffeur_questionnaire_sessions
  where token_hash = p_token_hash
  for update;

  if not found then
    raise exception 'invalid_session';
  end if;

  select id into v_submission_id
  from public.chauffeur_submissions
  where driver_id = v_session.driver_id
    and idempotency_key = p_idempotency_key;

  if found then
    return v_submission_id;
  end if;

  if v_session.invalidated_at is not null or v_session.expires_at <= now() then
    raise exception 'invalid_session';
  end if;

  select * into v_cycle
  from public.chauffeur_submission_cycles
  where id = v_session.cycle_id
  for update;

  if v_cycle.status not in ('NOT_STARTED', 'IN_PROGRESS', 'REOPENED') or v_cycle.locked_at is not null then
    raise exception 'already_submitted';
  end if;

  begin
    insert into public.chauffeur_submissions (
      cycle_id, profile_id, driver_id, questionnaire_version_id,
      answers, completion_pct, idempotency_key
    ) values (
      v_cycle.id, v_cycle.profile_id, v_cycle.driver_id, v_cycle.questionnaire_version_id,
      coalesce(p_answers, '{}'::jsonb), coalesce(p_completion_pct, 0), p_idempotency_key
    )
    returning id into v_submission_id;
  exception
    when unique_violation then
      raise exception 'already_submitted';
  end;

  update public.chauffeur_submission_cycles
  set status = 'SUBMITTED',
      submitted_at = now(),
      locked_at = now(),
      updated_at = now()
  where id = v_cycle.id;

  update public.chauffeur_profiles
  set current_status = 'SUBMITTED',
      completion_pct = coalesce(p_completion_pct, 0),
      last_submitted_at = now(),
      updated_at = now()
  where id = v_cycle.profile_id;

  update public.chauffeur_questionnaire_sessions
  set invalidated_at = now()
  where cycle_id = v_cycle.id
    and invalidated_at is null;

  insert into public.chauffeur_profile_audit (driver_id, cycle_id, actor_type, action, metadata)
  values (v_cycle.driver_id, v_cycle.id, 'public_session', 'submitted', jsonb_build_object('submission_id', v_submission_id));

  return v_submission_id;
end;
$$;

create or replace function public.chauffeur_reopen_questionnaire(
  p_driver_id uuid,
  p_admin_user_id uuid,
  p_reason text default null
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.chauffeur_profiles%rowtype;
  v_current public.chauffeur_submission_cycles%rowtype;
  v_new_cycle_id uuid;
  v_version_id uuid;
begin
  if p_driver_id is null or p_admin_user_id is null then
    raise exception 'invalid_reopen';
  end if;

  select * into v_profile
  from public.chauffeur_profiles
  where driver_id = p_driver_id
  for update;

  if not found then
    raise exception 'profile_not_found';
  end if;

  select * into v_current
  from public.chauffeur_submission_cycles
  where id = v_profile.current_cycle_id
  for update;

  if v_current.status not in ('SUBMITTED', 'REVIEWED') then
    raise exception 'cycle_not_locked';
  end if;

  select id into v_version_id
  from public.chauffeur_questionnaire_versions
  where is_active = true
  order by published_at desc nulls last
  limit 1;

  insert into public.chauffeur_submission_cycles (
    profile_id, driver_id, cycle_number, questionnaire_version_id, status, reopened_at, reopened_by, reopen_reason
  ) values (
    v_profile.id, p_driver_id, v_current.cycle_number + 1, v_version_id, 'REOPENED', now(), p_admin_user_id, p_reason
  ) returning id into v_new_cycle_id;

  update public.chauffeur_profiles
  set current_cycle_id = v_new_cycle_id,
      current_status = 'REOPENED',
      updated_at = now()
  where id = v_profile.id;

  insert into public.chauffeur_reopen_history (
    driver_id, previous_cycle_id, new_cycle_id, reopened_by, reason
  ) values (
    p_driver_id, v_current.id, v_new_cycle_id, p_admin_user_id, p_reason
  );

  insert into public.chauffeur_profile_audit (driver_id, cycle_id, actor_type, actor_id, action, metadata)
  values (
    p_driver_id, v_new_cycle_id, 'admin', p_admin_user_id, 'reopened',
    jsonb_build_object('previous_cycle_id', v_current.id)
  );

  return v_new_cycle_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- RLS + least privilege
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array[
    'chauffeur_questionnaire_versions',
    'chauffeur_profiles',
    'chauffeur_submission_cycles',
    'chauffeur_questionnaire_sessions',
    'chauffeur_questionnaire_drafts',
    'chauffeur_submissions',
    'chauffeur_profile_languages',
    'chauffeur_profile_location_scores',
    'chauffeur_commercial_rates',
    'chauffeur_score_versions',
    'chauffeur_internal_scores',
    'chauffeur_admin_notes',
    'chauffeur_reopen_history',
    'chauffeur_profile_audit'
  ]
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated, public', t);
    execute format('grant all on table public.%I to service_role', t);
  end loop;
end $$;

revoke all on function public.chauffeur_submit_questionnaire(text, jsonb, text, numeric) from public, anon, authenticated;
revoke all on function public.chauffeur_reopen_questionnaire(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.chauffeur_submit_questionnaire(text, jsonb, text, numeric) to service_role;
grant execute on function public.chauffeur_reopen_questionnaire(uuid, uuid, text) to service_role;

commit;
