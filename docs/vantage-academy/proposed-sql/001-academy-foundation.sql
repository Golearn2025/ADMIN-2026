-- PROPOSED ONLY. Do not execute. Not an applied migration.
-- Phase 2A finalised foundation. Target after approval: VL NEW (ruskhucrvjvuuzwlboqn)
-- Scope: smallest Academy foundation for catalog, versioning, structured lessons,
-- optional media, learners, enrolments, progress and essential audit.
-- Reuses organizations, organization_members and drivers.
-- Does not create duplicate user, driver, organisation or vehicle identities.
-- Does not ALTER existing production tables.
-- Does not depend on Phase 6 migration history.
-- Does not touch chauffeur_*, eligibility, pricing, bookings or questionnaire v1.
-- Completion of enrolment/progress is learning completion, not accreditation.
-- Certificates, examinations and annual badges remain in future-deferred.sql.
-- academy_learners stays in this foundation. Owner decision, 1 January 2027.
-- Local fixture IDs are not UUIDs and must not be copied into these tables.

begin;

create table if not exists public.academy_media (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  storage_key text not null,
  kind text not null check (kind in ('image', 'document', 'video')),
  alt text not null,
  created_by uuid null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, storage_key),
  unique (id, organization_id)
);

create table if not exists public.academy_courses (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  code text not null,
  status text not null default 'draft' check (status in ('draft', 'published', 'archived', 'superseded')),
  current_draft_version_id uuid null,
  current_published_version_id uuid null,
  created_by uuid null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, code),
  unique (id, organization_id)
);

create table if not exists public.academy_course_versions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  course_id uuid not null,
  version_number integer not null check (version_number >= 1),
  status text not null default 'draft' check (status in ('draft', 'published', 'archived', 'superseded')),
  title text not null,
  description text not null default '',
  cover_media_id uuid null,
  category text not null,
  audience text not null check (audience in ('vl_chauffeur', 'partner_chauffeur', 'external_learner')),
  estimated_duration_minutes integer not null check (estimated_duration_minutes >= 1),
  required boolean not null default false,
  language text not null default 'en-GB',
  content_hash text null,
  published_at timestamptz null,
  created_by uuid null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (course_id, version_number),
  unique (id, organization_id),
  unique (id, course_id),
  foreign key (course_id, organization_id)
    references public.academy_courses(id, organization_id) on delete restrict,
  foreign key (cover_media_id, organization_id)
    references public.academy_media(id, organization_id) on delete restrict,
  check (
    (status = 'draft' and published_at is null)
    or (status <> 'draft' and published_at is not null and content_hash is not null)
  )
);

alter table public.academy_courses
  drop constraint if exists academy_courses_current_draft_version_fk,
  drop constraint if exists academy_courses_current_published_version_fk;

alter table public.academy_courses
  add constraint academy_courses_current_draft_version_fk
    foreign key (current_draft_version_id, id)
    references public.academy_course_versions(id, course_id) on delete restrict,
  add constraint academy_courses_current_published_version_fk
    foreign key (current_published_version_id, id)
    references public.academy_course_versions(id, course_id) on delete restrict;

create table if not exists public.academy_modules (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  course_version_id uuid not null,
  title text not null,
  summary text not null default '',
  sort_order integer not null check (sort_order >= 1),
  unique (course_version_id, sort_order) deferrable initially deferred,
  unique (id, organization_id),
  unique (id, course_version_id),
  foreign key (course_version_id, organization_id)
    references public.academy_course_versions(id, organization_id) on delete restrict
);

create table if not exists public.academy_lessons (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  module_id uuid not null,
  course_version_id uuid not null,
  title text not null,
  template text not null check (template in (
    'text',
    'image',
    'do_dont',
    'interactive_scenario',
    'conversation_simulation',
    'interactive_checklist',
    'process_timeline',
    'rules_policy',
    'knowledge_check'
  )),
  minutes integer not null check (minutes >= 1),
  icon text not null default 'shield',
  media_id uuid null,
  sort_order integer not null check (sort_order >= 1),
  content jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (module_id, sort_order) deferrable initially deferred,
  unique (id, organization_id),
  unique (id, course_version_id),
  foreign key (module_id, course_version_id)
    references public.academy_modules(id, course_version_id) on delete restrict,
  foreign key (course_version_id, organization_id)
    references public.academy_course_versions(id, organization_id) on delete restrict,
  foreign key (media_id, organization_id)
    references public.academy_media(id, organization_id) on delete restrict
);

-- External, corporate, international, paid and Omni learners stay on academy_learners.
-- VL chauffeurs enrol on drivers.id. A learner who later becomes a chauffeur keeps
-- academy_learners.id and receives linked_driver_id. Historical enrolments stay put.
create table if not exists public.academy_learners (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  auth_user_id uuid null,
  linked_driver_id uuid null references public.drivers(id) on delete restrict,
  display_name text not null,
  status text not null default 'active' check (status in ('invited', 'active', 'withdrawn')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, organization_id)
);

create unique index if not exists academy_learners_org_auth_uidx
  on public.academy_learners (organization_id, auth_user_id)
  where auth_user_id is not null;

create unique index if not exists academy_learners_org_linked_driver_uidx
  on public.academy_learners (organization_id, linked_driver_id)
  where linked_driver_id is not null;

create table if not exists public.academy_enrolments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  course_id uuid not null,
  course_version_id uuid not null,
  driver_id uuid null references public.drivers(id) on delete restrict,
  learner_id uuid null,
  cycle_number integer not null default 1 check (cycle_number >= 1),
  status text not null default 'active' check (status in ('invited', 'active', 'completed', 'withdrawn', 'expired')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, organization_id),
  unique (id, course_version_id),
  foreign key (course_id, organization_id)
    references public.academy_courses(id, organization_id) on delete restrict,
  foreign key (course_version_id, course_id)
    references public.academy_course_versions(id, course_id) on delete restrict,
  foreign key (learner_id, organization_id)
    references public.academy_learners(id, organization_id) on delete restrict,
  check (
    (driver_id is not null and learner_id is null)
    or (driver_id is null and learner_id is not null)
  )
);

create unique index if not exists academy_enrolments_driver_cycle_uidx
  on public.academy_enrolments (driver_id, course_id, cycle_number)
  where driver_id is not null;

create unique index if not exists academy_enrolments_learner_cycle_uidx
  on public.academy_enrolments (learner_id, course_id, cycle_number)
  where learner_id is not null;

create unique index if not exists academy_enrolments_active_driver_uidx
  on public.academy_enrolments (driver_id, course_id)
  where driver_id is not null and status in ('invited', 'active');

create unique index if not exists academy_enrolments_active_learner_uidx
  on public.academy_enrolments (learner_id, course_id)
  where learner_id is not null and status in ('invited', 'active');

create table if not exists public.academy_lesson_progress (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  enrolment_id uuid not null,
  lesson_id uuid not null,
  course_version_id uuid not null,
  status text not null default 'not_started' check (status in ('not_started', 'in_progress', 'completed')),
  selected_answer_id text null,
  last_result_correct boolean null,
  updated_at timestamptz not null default now(),
  unique (enrolment_id, lesson_id),
  foreign key (enrolment_id, organization_id)
    references public.academy_enrolments(id, organization_id) on delete restrict,
  foreign key (enrolment_id, course_version_id)
    references public.academy_enrolments(id, course_version_id) on delete restrict,
  foreign key (lesson_id, course_version_id)
    references public.academy_lessons(id, course_version_id) on delete restrict
);

create table if not exists public.academy_audit (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  actor_user_id uuid null,
  action text not null,
  object_type text not null,
  object_id uuid not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists academy_courses_org_status_idx
  on public.academy_courses (organization_id, status);
create index if not exists academy_course_versions_org_course_idx
  on public.academy_course_versions (organization_id, course_id, version_number);
create index if not exists academy_modules_version_sort_idx
  on public.academy_modules (course_version_id, sort_order);
create index if not exists academy_lessons_version_sort_idx
  on public.academy_lessons (course_version_id, sort_order);
create index if not exists academy_learners_org_status_idx
  on public.academy_learners (organization_id, status);
create index if not exists academy_enrolments_org_status_idx
  on public.academy_enrolments (organization_id, status);
create index if not exists academy_enrolments_driver_status_idx
  on public.academy_enrolments (driver_id, status);
create index if not exists academy_progress_enrolment_idx
  on public.academy_lesson_progress (enrolment_id, status);
create index if not exists academy_audit_org_created_idx
  on public.academy_audit (organization_id, created_at desc);

create or replace function public.academy_prevent_published_mutation()
returns trigger
language plpgsql
as $$
declare
  version_status text;
begin
  if tg_table_name = 'academy_course_versions' then
    if old.status in ('published', 'superseded', 'archived') then
      if new.status in ('superseded', 'archived')
         and new.organization_id = old.organization_id
         and new.course_id = old.course_id
         and new.version_number = old.version_number
         and new.title = old.title
         and new.description = old.description
         and new.cover_media_id is not distinct from old.cover_media_id
         and new.category = old.category
         and new.audience = old.audience
         and new.estimated_duration_minutes = old.estimated_duration_minutes
         and new.required = old.required
         and new.language = old.language
         and new.content_hash is not distinct from old.content_hash
         and new.published_at is not distinct from old.published_at then
        return new;
      end if;
      raise exception 'Published Academy course versions are immutable';
    end if;
    return new;
  end if;

  select status into version_status
  from public.academy_course_versions
  where id = coalesce(new.course_version_id, old.course_version_id);

  if version_status in ('published', 'superseded', 'archived') then
    raise exception 'Published Academy content is immutable';
  end if;
  return coalesce(new, old);
end;
$$;

create or replace function public.academy_protect_historical_media()
returns trigger
language plpgsql
as $$
begin
  if exists (
    select 1
    from public.academy_course_versions v
    where v.cover_media_id = old.id
      and v.status in ('published', 'superseded', 'archived')
  ) or exists (
    select 1
    from public.academy_lessons l
    join public.academy_course_versions v on v.id = l.course_version_id
    where l.media_id = old.id
      and v.status in ('published', 'superseded', 'archived')
  ) then
    raise exception 'Academy media referenced by a published version is immutable';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create or replace function public.academy_enforce_identity_consistency()
returns trigger
language plpgsql
as $$
declare
  driver_org uuid;
  learner_org uuid;
  linked_driver uuid;
begin
  if tg_table_name = 'academy_learners' then
    if new.linked_driver_id is not null then
      select organization_id into driver_org from public.drivers where id = new.linked_driver_id;
      if driver_org is distinct from new.organization_id then
        raise exception 'Linked Academy driver must belong to the same organisation';
      end if;
    end if;
    return new;
  end if;

  if new.driver_id is not null then
    select organization_id into driver_org from public.drivers where id = new.driver_id;
    if driver_org is distinct from new.organization_id then
      raise exception 'Academy driver enrolment must stay inside the driver organisation';
    end if;
  end if;

  if new.learner_id is not null then
    select organization_id, linked_driver_id
      into learner_org, linked_driver
    from public.academy_learners
    where id = new.learner_id;
    if learner_org is distinct from new.organization_id then
      raise exception 'Academy learner enrolment must stay inside the learner organisation';
    end if;
    if linked_driver is not null and new.status in ('invited', 'active') then
      raise exception 'A converted Academy learner must enrol through drivers.id';
    end if;
  end if;

  return new;
end;
$$;

create or replace function public.academy_protect_progress_history()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Academy lesson progress cannot be deleted';
  end if;
  if old.status = 'completed' and new.status <> 'completed' then
    raise exception 'Completed Academy lesson progress cannot be reopened';
  end if;
  if old.enrolment_id <> new.enrolment_id
     or old.lesson_id <> new.lesson_id
     or old.course_version_id <> new.course_version_id
     or old.organization_id <> new.organization_id then
    raise exception 'Academy lesson progress identity is immutable';
  end if;
  return new;
end;
$$;

create or replace function public.academy_protect_audit()
returns trigger
language plpgsql
as $$
begin
  raise exception 'Academy audit is append-only';
end;
$$;

drop trigger if exists academy_course_versions_immutable on public.academy_course_versions;
create trigger academy_course_versions_immutable
  before update or delete on public.academy_course_versions
  for each row execute function public.academy_prevent_published_mutation();

drop trigger if exists academy_modules_immutable on public.academy_modules;
create trigger academy_modules_immutable
  before insert or update or delete on public.academy_modules
  for each row execute function public.academy_prevent_published_mutation();

drop trigger if exists academy_lessons_immutable on public.academy_lessons;
create trigger academy_lessons_immutable
  before insert or update or delete on public.academy_lessons
  for each row execute function public.academy_prevent_published_mutation();

drop trigger if exists academy_media_historical_immutable on public.academy_media;
create trigger academy_media_historical_immutable
  before update or delete on public.academy_media
  for each row execute function public.academy_protect_historical_media();

drop trigger if exists academy_learners_identity_consistency on public.academy_learners;
create trigger academy_learners_identity_consistency
  before insert or update on public.academy_learners
  for each row execute function public.academy_enforce_identity_consistency();

drop trigger if exists academy_enrolments_identity_consistency on public.academy_enrolments;
create trigger academy_enrolments_identity_consistency
  before insert or update on public.academy_enrolments
  for each row execute function public.academy_enforce_identity_consistency();

drop trigger if exists academy_progress_history_protect on public.academy_lesson_progress;
create trigger academy_progress_history_protect
  before update or delete on public.academy_lesson_progress
  for each row execute function public.academy_protect_progress_history();

drop trigger if exists academy_audit_append_only on public.academy_audit;
create trigger academy_audit_append_only
  before update or delete on public.academy_audit
  for each row execute function public.academy_protect_audit();

alter table public.academy_media enable row level security;
alter table public.academy_courses enable row level security;
alter table public.academy_course_versions enable row level security;
alter table public.academy_modules enable row level security;
alter table public.academy_lessons enable row level security;
alter table public.academy_learners enable row level security;
alter table public.academy_enrolments enable row level security;
alter table public.academy_lesson_progress enable row level security;
alter table public.academy_audit enable row level security;

revoke all on table public.academy_media from public, anon, authenticated;
revoke all on table public.academy_courses from public, anon, authenticated;
revoke all on table public.academy_course_versions from public, anon, authenticated;
revoke all on table public.academy_modules from public, anon, authenticated;
revoke all on table public.academy_lessons from public, anon, authenticated;
revoke all on table public.academy_learners from public, anon, authenticated;
revoke all on table public.academy_enrolments from public, anon, authenticated;
revoke all on table public.academy_lesson_progress from public, anon, authenticated;
revoke all on table public.academy_audit from public, anon, authenticated;

grant all on table public.academy_media to service_role;
grant all on table public.academy_courses to service_role;
grant all on table public.academy_course_versions to service_role;
grant all on table public.academy_modules to service_role;
grant all on table public.academy_lessons to service_role;
grant all on table public.academy_learners to service_role;
grant all on table public.academy_enrolments to service_role;
grant all on table public.academy_lesson_progress to service_role;
grant all on table public.academy_audit to service_role;

revoke all on function public.academy_prevent_published_mutation() from public, anon, authenticated;
revoke all on function public.academy_protect_historical_media() from public, anon, authenticated;
revoke all on function public.academy_enforce_identity_consistency() from public, anon, authenticated;
revoke all on function public.academy_protect_progress_history() from public, anon, authenticated;
revoke all on function public.academy_protect_audit() from public, anon, authenticated;
grant execute on function public.academy_prevent_published_mutation() to service_role;
grant execute on function public.academy_protect_historical_media() to service_role;
grant execute on function public.academy_enforce_identity_consistency() to service_role;
grant execute on function public.academy_protect_progress_history() to service_role;
grant execute on function public.academy_protect_audit() to service_role;

-- Access model matches live chauffeur_* tables: RLS on, no anon/authenticated grants,
-- no client policies. service_role bypasses RLS, so Admin/Driver servers must authorise
-- and scope every read and write by organization_id after requireAdminAccess() or driver auth.
-- Organisation isolation is stored on every Academy table and checked by composite FKs.
-- Driver organisation consistency is enforced by trigger, without altering public.drivers.

commit;
