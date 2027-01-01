-- PHASE 2A COMPLETE REVIEW COPY. PROPOSED ONLY. Do not execute.
-- Not an active migration. Do not copy into supabase/migrations/ without owner approval.
-- Target after approval: VL NEW (ruskhucrvjvuuzwlboqn)

-- ========== 001-academy-foundation.sql ==========
-- PROPOSED ONLY. Do not execute. Not an applied migration.
-- Phase 2A finalised foundation. Target after approval: VL NEW (ruskhucrvjvuuzwlboqn)
-- Scope: smallest Academy foundation for catalog, versioning, structured lessons,
-- optional media, enrolments, progress and essential audit.
-- Reuses organizations, organization_members and drivers.
-- Does not create duplicate user, driver, organisation or vehicle identities.
-- Does not touch chauffeur_*, eligibility, pricing, bookings or questionnaire v1.
-- Completion of enrolment/progress is learning completion, not accreditation.
-- Certificates, examinations and accreditation remain in future-deferred.sql.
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
  unique (organization_id, storage_key)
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
  unique (organization_id, code)
);

create table if not exists public.academy_course_versions (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.academy_courses(id) on delete restrict,
  version_number integer not null check (version_number >= 1),
  status text not null default 'draft' check (status in ('draft', 'published', 'archived', 'superseded')),
  title text not null,
  description text not null default '',
  cover_media_id uuid null references public.academy_media(id) on delete restrict,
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
    foreign key (current_draft_version_id) references public.academy_course_versions(id) on delete restrict,
  add constraint academy_courses_current_published_version_fk
    foreign key (current_published_version_id) references public.academy_course_versions(id) on delete restrict;

create table if not exists public.academy_modules (
  id uuid primary key default gen_random_uuid(),
  course_version_id uuid not null references public.academy_course_versions(id) on delete restrict,
  title text not null,
  summary text not null default '',
  sort_order integer not null check (sort_order >= 1),
  unique (course_version_id, sort_order) deferrable initially deferred
);

create table if not exists public.academy_lessons (
  id uuid primary key default gen_random_uuid(),
  module_id uuid not null references public.academy_modules(id) on delete restrict,
  course_version_id uuid not null references public.academy_course_versions(id) on delete restrict,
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
  media_id uuid null references public.academy_media(id) on delete restrict,
  sort_order integer not null check (sort_order >= 1),
  content jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (module_id, sort_order) deferrable initially deferred
);

-- Learners stay outside operational driver identity.
-- VL chauffeurs enrol on drivers.id. Local preview and future external learners use academy_learners.
-- Owner still approves whether this table is applied in the first live migration.
create table if not exists public.academy_learners (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  auth_user_id uuid null,
  display_name text not null,
  status text not null default 'active' check (status in ('invited', 'active', 'withdrawn')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.academy_enrolments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  course_id uuid not null references public.academy_courses(id) on delete restrict,
  course_version_id uuid not null references public.academy_course_versions(id) on delete restrict,
  driver_id uuid null references public.drivers(id) on delete restrict,
  learner_id uuid null references public.academy_learners(id) on delete restrict,
  status text not null default 'active' check (status in ('invited', 'active', 'completed', 'withdrawn', 'expired')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    (driver_id is not null and learner_id is null)
    or (driver_id is null and learner_id is not null)
  )
);

create unique index if not exists academy_enrolments_active_driver_uidx
  on public.academy_enrolments (driver_id, course_version_id)
  where driver_id is not null and status in ('invited', 'active');

create unique index if not exists academy_enrolments_active_learner_uidx
  on public.academy_enrolments (learner_id, course_version_id)
  where learner_id is not null and status in ('invited', 'active');

create table if not exists public.academy_lesson_progress (
  id uuid primary key default gen_random_uuid(),
  enrolment_id uuid not null references public.academy_enrolments(id) on delete restrict,
  lesson_id uuid not null references public.academy_lessons(id) on delete restrict,
  status text not null default 'not_started' check (status in ('not_started', 'in_progress', 'completed')),
  selected_answer_id text null,
  last_result_correct boolean null,
  updated_at timestamptz not null default now(),
  unique (enrolment_id, lesson_id)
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
create index if not exists academy_course_versions_course_idx
  on public.academy_course_versions (course_id, version_number);
create index if not exists academy_modules_version_sort_idx
  on public.academy_modules (course_version_id, sort_order);
create index if not exists academy_lessons_version_sort_idx
  on public.academy_lessons (course_version_id, sort_order);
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
grant execute on function public.academy_prevent_published_mutation() to service_role;

-- Access model matches live chauffeur_* tables: RLS on, no anon/authenticated grants,
-- no client policies. Reads and writes go through the Admin/Driver server using service_role.
-- Organisation isolation is enforced by organization_id on every Academy root row
-- and by server checks against organization_members / drivers.organization_id.

commit;

-- ========== 001-academy-foundation-validate.sql ==========
-- PROPOSED VALIDATION ONLY. Read-only. Do not treat as an applied migration.

select n.nspname as schema, c.relname as name, c.relkind, c.relrowsecurity as rls
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname like 'academy_%'
order by c.relname;

select conrelid::regclass as table_name, conname, pg_get_constraintdef(oid) as definition
from pg_constraint
where conrelid::regclass::text like 'academy_%'
order by 1, 2;

select tablename, indexname, indexdef
from pg_indexes
where schemaname = 'public' and tablename like 'academy_%'
order by 1, 2;

select c.relname as table_name, c.relacl::text as acl
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relname like 'academy_%'
order by 1;

select pol.polname, cls.relname
from pg_policy pol
join pg_class cls on cls.oid = pol.polrelid
where cls.relname like 'academy_%';

select tgname, tgrelid::regclass
from pg_trigger
where not tgisinternal and tgrelid::regclass::text like 'academy_%'
order by 2, 1;

-- ========== 001-academy-foundation-rollback.sql ==========
-- PROPOSED ROLLBACK ONLY. Do not execute.
-- Safe only before Academy holds live enrolments, progress or audit that must be retained.
-- If learning history exists, disable writes and archive. Do not drop.

begin;

drop trigger if exists academy_lessons_immutable on public.academy_lessons;
drop trigger if exists academy_modules_immutable on public.academy_modules;
drop trigger if exists academy_course_versions_immutable on public.academy_course_versions;
drop function if exists public.academy_prevent_published_mutation();

alter table if exists public.academy_courses
  drop constraint if exists academy_courses_current_draft_version_fk,
  drop constraint if exists academy_courses_current_published_version_fk;

drop table if exists public.academy_lesson_progress;
drop table if exists public.academy_enrolments;
drop table if exists public.academy_learners;
drop table if exists public.academy_lessons;
drop table if exists public.academy_modules;
drop table if exists public.academy_course_versions;
drop table if exists public.academy_courses;
drop table if exists public.academy_media;
drop table if exists public.academy_audit;

-- Rollback must not alter chauffeur_*, drivers, organizations, vehicles,
-- eligibility, pricing, bookings or questionnaire v1.

commit;

-- ========== future-deferred.sql ==========
-- DEFERRED PROPOSALS ONLY. Do not execute. Not part of the first Academy migration.
-- Each area needs a separate owner decision and its own later migration.

-- Formal examinations
-- academy_question_bank
-- academy_question_versions
-- academy_assessment_versions
-- academy_assessment_questions
-- academy_attempts
-- academy_submitted_answers
-- academy_assessment_results

-- Certificate issuance
-- academy_certificates

-- Accreditation and renewal
-- academy_accreditations
-- academy_renewal_cycles

-- Badges
-- academy_badge_rules
-- academy_badge_awards

-- Professional Passport
-- academy_passport_snapshots
-- academy_training_hour_events

-- Digital agreements
-- academy_agreements
-- academy_agreement_acceptances

-- Commercial rate cards
-- Keep using chauffeur_commercial_rates for requested rates.
-- A later Academy commercial catalogue must not determine payout.

-- External subscriptions
-- academy_entitlements
-- academy_subscription_events

-- Production media
-- private Academy storage bucket with signed URLs
-- do not reuse public driver-documents, vehicle-documents or driver-profile-photos
