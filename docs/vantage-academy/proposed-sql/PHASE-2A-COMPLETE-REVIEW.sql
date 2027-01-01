-- PHASE 2A FINAL INTEGRITY REVIEW COPY. PROPOSED ONLY. Do not execute against VL NEW.
-- Not an active migration. Phase 2A is not approved. Phase 2B is not authorised.

-- ========== 001-academy-foundation.sql ==========
-- PROPOSED ONLY. Do not execute against VL NEW or any live project.
-- Phase 2A.3 integrity foundation. Target after approval: VL NEW (ruskhucrvjvuuzwlboqn)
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
--
-- Database-enforced: composite organisation FKs, identity XOR, cycle uniqueness,
-- published-content immutability, completed-history protection, append-only audit,
-- conversion function checks, least-privilege grants.
-- Application-enforced: requireAdminAccess / driver auth, organisation scoping of
-- service_role reads and writes. service_role bypasses RLS.

begin;

create table public.academy_media (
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

create table public.academy_courses (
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

create table public.academy_course_versions (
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
  add constraint academy_courses_current_draft_version_fk
    foreign key (current_draft_version_id, id)
    references public.academy_course_versions(id, course_id) on delete restrict,
  add constraint academy_courses_current_published_version_fk
    foreign key (current_published_version_id, id)
    references public.academy_course_versions(id, course_id) on delete restrict;

create table public.academy_modules (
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

create table public.academy_lessons (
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
create table public.academy_learners (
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

create unique index academy_learners_org_auth_uidx
  on public.academy_learners (organization_id, auth_user_id)
  where auth_user_id is not null;

create unique index academy_learners_org_linked_driver_uidx
  on public.academy_learners (organization_id, linked_driver_id)
  where linked_driver_id is not null;

create table public.academy_enrolments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  course_id uuid not null,
  course_version_id uuid not null,
  driver_id uuid null references public.drivers(id) on delete restrict,
  learner_id uuid null,
  cycle_number integer not null default 1 check (cycle_number >= 1),
  status text not null default 'active' check (status in ('invited', 'active', 'completed', 'withdrawn', 'expired')),
  completed_at timestamptz null,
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
  ),
  check (
    (status = 'completed' and completed_at is not null)
    or (status <> 'completed' and completed_at is null)
  )
);

create unique index academy_enrolments_driver_cycle_uidx
  on public.academy_enrolments (driver_id, course_id, cycle_number)
  where driver_id is not null;

create unique index academy_enrolments_learner_cycle_uidx
  on public.academy_enrolments (learner_id, course_id, cycle_number)
  where learner_id is not null;

create unique index academy_enrolments_active_driver_uidx
  on public.academy_enrolments (driver_id, course_id)
  where driver_id is not null and status in ('invited', 'active');

create unique index academy_enrolments_active_learner_uidx
  on public.academy_enrolments (learner_id, course_id)
  where learner_id is not null and status in ('invited', 'active');

create table public.academy_lesson_progress (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  enrolment_id uuid not null,
  lesson_id uuid not null,
  course_version_id uuid not null,
  status text not null default 'not_started' check (status in ('not_started', 'in_progress', 'completed')),
  selected_answer_id text null,
  last_result_correct boolean null,
  completed_at timestamptz null,
  updated_at timestamptz not null default now(),
  unique (enrolment_id, lesson_id),
  unique (id, organization_id),
  foreign key (enrolment_id, organization_id)
    references public.academy_enrolments(id, organization_id) on delete restrict,
  foreign key (enrolment_id, course_version_id)
    references public.academy_enrolments(id, course_version_id) on delete restrict,
  foreign key (lesson_id, course_version_id)
    references public.academy_lessons(id, course_version_id) on delete restrict,
  check (
    (status = 'completed' and completed_at is not null)
    or (status <> 'completed' and completed_at is null)
  )
);

create table public.academy_audit (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  actor_user_id uuid null,
  action text not null,
  object_type text not null,
  object_id uuid not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index academy_courses_org_status_idx
  on public.academy_courses (organization_id, status);
create index academy_course_versions_org_course_idx
  on public.academy_course_versions (organization_id, course_id, version_number);
create index academy_modules_version_sort_idx
  on public.academy_modules (course_version_id, sort_order);
create index academy_lessons_version_sort_idx
  on public.academy_lessons (course_version_id, sort_order);
create index academy_learners_org_status_idx
  on public.academy_learners (organization_id, status);
create index academy_enrolments_org_status_idx
  on public.academy_enrolments (organization_id, status);
create index academy_enrolments_driver_status_idx
  on public.academy_enrolments (driver_id, status);
create index academy_progress_enrolment_idx
  on public.academy_lesson_progress (enrolment_id, status);
create index academy_audit_org_created_idx
  on public.academy_audit (organization_id, created_at desc);

create or replace function public.academy_version_is_frozen(p_version_id uuid)
returns boolean
language sql
stable
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.academy_course_versions
    where id = p_version_id
      and status in ('published', 'superseded', 'archived')
  );
$$;

create or replace function public.academy_forbid_truncate()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  raise exception 'Academy tables cannot be truncated';
end;
$$;

create or replace function public.academy_protect_course_row()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'DELETE' then
    if exists (
      select 1
      from public.academy_course_versions
      where course_id = old.id
        and status in ('published', 'superseded', 'archived')
    ) then
      raise exception 'Academy courses with published history cannot be deleted';
    end if;
    return old;
  end if;

  if new.id is distinct from old.id
     or new.organization_id is distinct from old.organization_id then
    raise exception 'Academy course identity and organisation are immutable';
  end if;

  if old.status in ('published', 'superseded', 'archived')
     and new.code is distinct from old.code then
    raise exception 'Published Academy course code is immutable';
  end if;

  return new;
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

create or replace function public.academy_protect_historical_media()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'UPDATE' then
    if new.id is distinct from old.id
       or new.organization_id is distinct from old.organization_id then
      raise exception 'Academy media identity and organisation are immutable';
    end if;
  end if;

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

create or replace function public.academy_assert_learner_driver_link(
  p_organization_id uuid,
  p_learner_id uuid,
  p_driver_id uuid
)
returns void
language plpgsql
set search_path = public, pg_temp
as $$
declare
  driver_org uuid;
  conflict_course uuid;
  conflict_cycle integer;
begin
  perform public.academy_lock_enrolment_identities(p_learner_id, p_driver_id);

  select organization_id into driver_org
  from public.drivers
  where id = p_driver_id;
  if driver_org is distinct from p_organization_id then
    raise exception 'Linked Academy driver must belong to the same organisation';
  end if;

  -- Read enrolments without FOR UPDATE. Enrolment UPDATE already holds the row
  -- lock before taking advisory locks; row-locking here would invert that order.
  select learner_enrolment.course_id, learner_enrolment.cycle_number
    into conflict_course, conflict_cycle
  from public.academy_enrolments learner_enrolment
  join public.academy_enrolments driver_enrolment
    on driver_enrolment.driver_id = p_driver_id
   and driver_enrolment.course_id = learner_enrolment.course_id
   and driver_enrolment.cycle_number = learner_enrolment.cycle_number
  where learner_enrolment.learner_id = p_learner_id
  limit 1;

  if conflict_course is not null then
    raise exception
      'Academy conversion rejected: learner and driver already share course % cycle %. Keep both enrolments and resolve the duplicate cycle before linking.',
      conflict_course, conflict_cycle;
  end if;

  select learner_enrolment.course_id
    into conflict_course
  from public.academy_enrolments learner_enrolment
  join public.academy_enrolments driver_enrolment
    on driver_enrolment.driver_id = p_driver_id
   and driver_enrolment.course_id = learner_enrolment.course_id
   and driver_enrolment.status in ('invited', 'active')
  where learner_enrolment.learner_id = p_learner_id
    and learner_enrolment.status in ('invited', 'active')
  limit 1;

  if conflict_course is not null then
    raise exception
      'Academy conversion rejected: learner and driver both have an open enrolment for course %. Keep both records and close or finish one path before linking.',
      conflict_course;
  end if;
end;
$$;

create or replace function public.academy_protect_learner_identity()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  driver_org uuid;
  linking boolean := false;
begin
  if tg_op = 'DELETE' then
    if exists (select 1 from public.academy_enrolments where learner_id = old.id) then
      raise exception 'Academy learners with education history cannot be deleted';
    end if;
    return old;
  end if;

  if tg_op = 'UPDATE' then
    if new.id is distinct from old.id
       or new.organization_id is distinct from old.organization_id then
      raise exception 'Academy learner identity and organisation are immutable';
    end if;
    if old.auth_user_id is not null
       and new.auth_user_id is distinct from old.auth_user_id then
      raise exception 'Academy learner auth identity is immutable once set';
    end if;
    if old.linked_driver_id is not null
       and new.linked_driver_id is distinct from old.linked_driver_id then
      raise exception 'Academy learner conversion cannot be reassigned or cleared';
    end if;
    linking := old.linked_driver_id is null and new.linked_driver_id is not null;
  elsif tg_op = 'INSERT' then
    linking := new.linked_driver_id is not null;
  end if;

  if new.linked_driver_id is not null then
    select organization_id into driver_org from public.drivers where id = new.linked_driver_id;
    if driver_org is distinct from new.organization_id then
      raise exception 'Linked Academy driver must belong to the same organisation';
    end if;
  end if;

  -- Direct INSERT or UPDATE of linked_driver_id cannot bypass conversion rules.
  if linking then
    perform public.academy_assert_learner_driver_link(
      new.organization_id,
      new.id,
      new.linked_driver_id
    );
  end if;

  return new;
end;
$$;

create or replace function public.academy_audit_learner_driver_link()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'INSERT' and new.linked_driver_id is not null then
    insert into public.academy_audit (
      organization_id, action, object_type, object_id, metadata
    ) values (
      new.organization_id,
      'learner.linked_to_driver',
      'academy_learner',
      new.id,
      jsonb_build_object('linked_driver_id', new.linked_driver_id, 'source', 'academy_learners')
    );
  elsif tg_op = 'UPDATE'
        and old.linked_driver_id is null
        and new.linked_driver_id is not null then
    insert into public.academy_audit (
      organization_id, action, object_type, object_id, metadata
    ) values (
      new.organization_id,
      'learner.linked_to_driver',
      'academy_learner',
      new.id,
      jsonb_build_object('linked_driver_id', new.linked_driver_id, 'source', 'academy_learners')
    );
  end if;
  return new;
end;
$$;

create or replace function public.academy_lock_enrolment_identities(
  p_learner_id uuid,
  p_driver_id uuid
)
returns void
language plpgsql
set search_path = public, pg_temp
as $$
begin
  -- Advisory locks avoid SELECT FOR UPDATE on public.drivers, which Academy must not alter.
  -- Canonical order is always driver key, then learner key, so conversion and enrolment cannot deadlock.
  if p_driver_id is not null then
    perform pg_advisory_xact_lock(881201, hashtext(p_driver_id::text));
  end if;
  if p_learner_id is not null then
    perform pg_advisory_xact_lock(881202, hashtext(p_learner_id::text));
  end if;
end;
$$;

create or replace function public.academy_enforce_identity_consistency()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  driver_org uuid;
  learner_org uuid;
  linked_driver uuid;
  paired_learner uuid;
begin
  perform public.academy_lock_enrolment_identities(new.learner_id, new.driver_id);

  if new.driver_id is not null then
    select organization_id into driver_org from public.drivers where id = new.driver_id;
    if driver_org is distinct from new.organization_id then
      raise exception 'Academy driver enrolment must stay inside the driver organisation';
    end if;

    select id into paired_learner
    from public.academy_learners
    where linked_driver_id = new.driver_id
      and organization_id = new.organization_id;

    if paired_learner is not null then
      perform public.academy_lock_enrolment_identities(paired_learner, new.driver_id);

      if exists (
        select 1
        from public.academy_enrolments
        where learner_id = paired_learner
          and course_id = new.course_id
          and cycle_number = new.cycle_number
          and id is distinct from new.id
      ) then
        raise exception 'A converted person cannot receive duplicate Academy credit for the same course cycle';
      end if;

      -- New driver enrolments cannot open a second path while the historical learner
      -- enrolment is still invited or active. Updates of an existing driver row stay allowed.
      if tg_op = 'INSERT'
         and new.status in ('invited', 'active')
         and exists (
           select 1
           from public.academy_enrolments
           where learner_id = paired_learner
             and course_id = new.course_id
             and status in ('invited', 'active')
             and id is distinct from new.id
         ) then
        raise exception 'A converted learner still has an active Academy path for this course';
      end if;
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

    -- Existing historical learner enrolments remain usable after conversion.
    -- Every new learner enrolment is blocked, regardless of the initial status.
    if tg_op = 'INSERT' and linked_driver is not null then
      raise exception 'A converted Academy learner must enrol through drivers.id';
    end if;

    if linked_driver is not null and exists (
      select 1
      from public.academy_enrolments
      where driver_id = linked_driver
        and course_id = new.course_id
        and cycle_number = new.cycle_number
        and id is distinct from new.id
    ) then
      raise exception 'A converted person cannot receive duplicate Academy credit for the same course cycle';
    end if;
  end if;

  return new;
end;
$$;

create or replace function public.academy_protect_enrolment_history()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Academy enrolments cannot be deleted';
  end if;

  if new.id is distinct from old.id
     or new.organization_id is distinct from old.organization_id
     or new.course_id is distinct from old.course_id
     or new.course_version_id is distinct from old.course_version_id
     or new.driver_id is distinct from old.driver_id
     or new.learner_id is distinct from old.learner_id
     or new.cycle_number is distinct from old.cycle_number
     or new.created_at is distinct from old.created_at then
    raise exception 'Academy enrolment identity is immutable';
  end if;

  if old.status = 'completed' then
    if new.status is distinct from old.status
       or new.completed_at is distinct from old.completed_at
       or new.updated_at is distinct from old.updated_at then
      raise exception 'Completed Academy enrolments cannot be modified or reopened';
    end if;
  end if;

  if old.status in ('withdrawn', 'expired')
     and new.status is distinct from old.status then
    raise exception 'Closed Academy enrolments cannot be reopened';
  end if;

  return new;
end;
$$;

create or replace function public.academy_protect_progress_history()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  enrolment_status text;
  enrolment_id uuid;
begin
  if tg_op = 'DELETE' then
    raise exception 'Academy lesson progress cannot be deleted';
  end if;

  enrolment_id := coalesce(new.enrolment_id, old.enrolment_id);
  select status into enrolment_status
  from public.academy_enrolments
  where id = enrolment_id
  for update;

  if enrolment_status in ('completed', 'withdrawn', 'expired') then
    raise exception 'Academy lesson progress cannot change after the enrolment is closed';
  end if;

  if tg_op = 'INSERT' then
    return new;
  end if;

  if old.id is distinct from new.id
     or old.enrolment_id is distinct from new.enrolment_id
     or old.lesson_id is distinct from new.lesson_id
     or old.course_version_id is distinct from new.course_version_id
     or old.organization_id is distinct from new.organization_id then
    raise exception 'Academy lesson progress identity is immutable';
  end if;

  if old.status = 'completed' then
    raise exception 'Completed Academy lesson progress cannot be modified or reopened';
  end if;

  return new;
end;
$$;

create or replace function public.academy_protect_audit()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  raise exception 'Academy audit is append-only';
end;
$$;

-- Conversion keeps academy_learners.id and historical learner_id enrolments.
-- Existing invited or active learner enrolments stay usable after conversion.
-- Conflicting driver and learner enrolments reject conversion. Records are preserved.
create or replace function public.academy_link_learner_to_driver(
  p_organization_id uuid,
  p_learner_id uuid,
  p_driver_id uuid
)
returns public.academy_learners
language plpgsql
set search_path = public, pg_temp
as $$
declare
  learner_row public.academy_learners;
  driver_org uuid;
  conflict_course uuid;
  conflict_cycle integer;
begin
  if p_organization_id is null or p_learner_id is null or p_driver_id is null then
    raise exception 'Academy conversion requires organisation, learner and driver identities';
  end if;

  perform public.academy_lock_enrolment_identities(p_learner_id, p_driver_id);

  select * into learner_row
  from public.academy_learners
  where id = p_learner_id;

  if not found then
    raise exception 'Academy learner was not found';
  end if;
  if learner_row.organization_id is distinct from p_organization_id then
    raise exception 'Academy conversion must stay inside the learner organisation';
  end if;

  select organization_id into driver_org
  from public.drivers
  where id = p_driver_id;
  if driver_org is distinct from p_organization_id then
    raise exception 'Linked Academy driver must belong to the same organisation';
  end if;

  if learner_row.linked_driver_id is not distinct from p_driver_id then
    return learner_row;
  end if;
  if learner_row.linked_driver_id is not null then
    raise exception 'Academy learner is already linked to a different driver';
  end if;

  -- The learner trigger repeats the same conflict checks, locks and audit write.
  -- Direct table writes therefore cannot bypass conversion integrity.
  perform public.academy_assert_learner_driver_link(
    p_organization_id,
    p_learner_id,
    p_driver_id
  );

  update public.academy_learners
  set linked_driver_id = p_driver_id,
      updated_at = now()
  where id = p_learner_id
  returning * into learner_row;

  return learner_row;
end;
$$;

create trigger academy_media_no_truncate
  before truncate on public.academy_media
  for each statement execute function public.academy_forbid_truncate();
create trigger academy_courses_no_truncate
  before truncate on public.academy_courses
  for each statement execute function public.academy_forbid_truncate();
create trigger academy_course_versions_no_truncate
  before truncate on public.academy_course_versions
  for each statement execute function public.academy_forbid_truncate();
create trigger academy_modules_no_truncate
  before truncate on public.academy_modules
  for each statement execute function public.academy_forbid_truncate();
create trigger academy_lessons_no_truncate
  before truncate on public.academy_lessons
  for each statement execute function public.academy_forbid_truncate();
create trigger academy_learners_no_truncate
  before truncate on public.academy_learners
  for each statement execute function public.academy_forbid_truncate();
create trigger academy_enrolments_no_truncate
  before truncate on public.academy_enrolments
  for each statement execute function public.academy_forbid_truncate();
create trigger academy_progress_no_truncate
  before truncate on public.academy_lesson_progress
  for each statement execute function public.academy_forbid_truncate();
create trigger academy_audit_no_truncate
  before truncate on public.academy_audit
  for each statement execute function public.academy_forbid_truncate();

create trigger academy_courses_protect
  before update or delete on public.academy_courses
  for each row execute function public.academy_protect_course_row();

create trigger academy_course_versions_immutable
  before update or delete on public.academy_course_versions
  for each row execute function public.academy_prevent_published_mutation();

create trigger academy_modules_immutable
  before insert or update or delete on public.academy_modules
  for each row execute function public.academy_prevent_published_mutation();

create trigger academy_lessons_immutable
  before insert or update or delete on public.academy_lessons
  for each row execute function public.academy_prevent_published_mutation();

create trigger academy_media_historical_immutable
  before update or delete on public.academy_media
  for each row execute function public.academy_protect_historical_media();

create trigger academy_learners_identity_protect
  before insert or update or delete on public.academy_learners
  for each row execute function public.academy_protect_learner_identity();

create trigger academy_learners_link_audit
  after insert or update on public.academy_learners
  for each row execute function public.academy_audit_learner_driver_link();

create trigger academy_enrolments_identity_consistency
  before insert or update on public.academy_enrolments
  for each row execute function public.academy_enforce_identity_consistency();

create trigger academy_enrolments_history_protect
  before update or delete on public.academy_enrolments
  for each row execute function public.academy_protect_enrolment_history();

create trigger academy_progress_history_protect
  before insert or update or delete on public.academy_lesson_progress
  for each row execute function public.academy_protect_progress_history();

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

-- No client policies. anon and authenticated receive no table grants.
-- Explicit deny policies remain a backstop if a future grant is added by mistake.
create policy academy_media_deny_client on public.academy_media
  for all to anon, authenticated using (false) with check (false);
create policy academy_courses_deny_client on public.academy_courses
  for all to anon, authenticated using (false) with check (false);
create policy academy_course_versions_deny_client on public.academy_course_versions
  for all to anon, authenticated using (false) with check (false);
create policy academy_modules_deny_client on public.academy_modules
  for all to anon, authenticated using (false) with check (false);
create policy academy_lessons_deny_client on public.academy_lessons
  for all to anon, authenticated using (false) with check (false);
create policy academy_learners_deny_client on public.academy_learners
  for all to anon, authenticated using (false) with check (false);
create policy academy_enrolments_deny_client on public.academy_enrolments
  for all to anon, authenticated using (false) with check (false);
create policy academy_progress_deny_client on public.academy_lesson_progress
  for all to anon, authenticated using (false) with check (false);
create policy academy_audit_deny_client on public.academy_audit
  for all to anon, authenticated using (false) with check (false);

revoke all on table public.academy_media from public, anon, authenticated, service_role;
revoke all on table public.academy_courses from public, anon, authenticated, service_role;
revoke all on table public.academy_course_versions from public, anon, authenticated, service_role;
revoke all on table public.academy_modules from public, anon, authenticated, service_role;
revoke all on table public.academy_lessons from public, anon, authenticated, service_role;
revoke all on table public.academy_learners from public, anon, authenticated, service_role;
revoke all on table public.academy_enrolments from public, anon, authenticated, service_role;
revoke all on table public.academy_lesson_progress from public, anon, authenticated, service_role;
revoke all on table public.academy_audit from public, anon, authenticated, service_role;

grant select, insert, update, delete on table public.academy_media to service_role;
grant select, insert, update, delete on table public.academy_courses to service_role;
grant select, insert, update, delete on table public.academy_course_versions to service_role;
grant select, insert, update, delete on table public.academy_modules to service_role;
grant select, insert, update, delete on table public.academy_lessons to service_role;
grant select, insert, update, delete on table public.academy_learners to service_role;
grant select, insert, update on table public.academy_enrolments to service_role;
grant select, insert, update on table public.academy_lesson_progress to service_role;
grant select, insert on table public.academy_audit to service_role;

revoke all on function public.academy_version_is_frozen(uuid) from public, anon, authenticated;
revoke all on function public.academy_forbid_truncate() from public, anon, authenticated;
revoke all on function public.academy_protect_course_row() from public, anon, authenticated;
revoke all on function public.academy_prevent_published_mutation() from public, anon, authenticated;
revoke all on function public.academy_protect_historical_media() from public, anon, authenticated;
revoke all on function public.academy_protect_learner_identity() from public, anon, authenticated;
revoke all on function public.academy_assert_learner_driver_link(uuid, uuid, uuid) from public, anon, authenticated;
revoke all on function public.academy_audit_learner_driver_link() from public, anon, authenticated;
revoke all on function public.academy_lock_enrolment_identities(uuid, uuid) from public, anon, authenticated;
revoke all on function public.academy_enforce_identity_consistency() from public, anon, authenticated;
revoke all on function public.academy_protect_enrolment_history() from public, anon, authenticated;
revoke all on function public.academy_protect_progress_history() from public, anon, authenticated;
revoke all on function public.academy_protect_audit() from public, anon, authenticated;
revoke all on function public.academy_link_learner_to_driver(uuid, uuid, uuid) from public, anon, authenticated;

grant execute on function public.academy_version_is_frozen(uuid) to service_role;
grant execute on function public.academy_forbid_truncate() to service_role;
grant execute on function public.academy_protect_course_row() to service_role;
grant execute on function public.academy_prevent_published_mutation() to service_role;
grant execute on function public.academy_protect_historical_media() to service_role;
grant execute on function public.academy_protect_learner_identity() to service_role;
grant execute on function public.academy_assert_learner_driver_link(uuid, uuid, uuid) to service_role;
grant execute on function public.academy_audit_learner_driver_link() to service_role;
grant execute on function public.academy_lock_enrolment_identities(uuid, uuid) to service_role;
grant execute on function public.academy_enforce_identity_consistency() to service_role;
grant execute on function public.academy_protect_enrolment_history() to service_role;
grant execute on function public.academy_protect_progress_history() to service_role;
grant execute on function public.academy_protect_audit() to service_role;
grant execute on function public.academy_link_learner_to_driver(uuid, uuid, uuid) to service_role;

-- Access model: RLS on, no anon/authenticated grants, deny-client policies.
-- service_role bypasses RLS, so Admin/Driver servers must authorise and scope
-- every read and write by organization_id after requireAdminAccess() or driver auth.
-- Organisation isolation is stored on every Academy table and checked by composite FKs.
-- Driver organisation consistency is enforced by trigger, without altering public.drivers.
-- Functions are SECURITY INVOKER with an explicit search_path.

commit;

-- ========== 001-academy-foundation-preflight.sql ==========
-- PROPOSED PRE-MIGRATION VERIFICATION ONLY. Read-only. Do not execute as a migration.
-- Target after approval: VL NEW (ruskhucrvjvuuzwlboqn)
-- Abort the later approved apply if any check below fails.

-- 1. Academy objects must be absent.
select n.nspname as schema, c.relname as name, c.relkind
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where c.relname like 'academy_%'
order by 1, 2;

select p.proname
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where p.proname like 'academy_%'
order by 1;

-- 2. Required reused identities must exist. No row contents.
select c.relname, c.relrowsecurity as rls
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relkind = 'r'
  and c.relname in ('organizations', 'organization_members', 'drivers')
order by 1;

select table_name, column_name
from information_schema.columns
where table_schema = 'public'
  and (
    (table_name = 'organizations' and column_name = 'id')
    or (table_name = 'organization_members' and column_name in ('organization_id', 'user_id', 'role'))
    or (table_name = 'drivers' and column_name in ('id', 'organization_id', 'user_id'))
  )
order by 1, 2;

-- 3. Aggregate counts only. No personal data.
select
  (select count(*) from public.organizations) as organizations,
  (select count(*) from public.drivers) as drivers,
  (select count(*) from public.organization_members) as organization_members;

-- 4. Existing production objects Academy must not alter.
select c.relname
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relkind = 'r'
  and (
    c.relname like 'chauffeur_%'
    or c.relname in ('organizations', 'organization_members', 'drivers', 'vehicles')
  )
order by 1;

-- 5. Live migration history. Academy must not depend on missing Phase 6 rows.
select count(*) as migration_count, max(version) as latest_version
from supabase_migrations.schema_migrations;

select version, name
from supabase_migrations.schema_migrations
where version like '20261231%'
   or name ilike '%phase6%'
   or name ilike '%academy%'
order by version;

-- 6. Questionnaire v1 remains the live professional questionnaire.
select version_code, is_active, (published_at is not null) as published
from public.chauffeur_questionnaire_versions
order by version_code;

-- ========== 001-academy-foundation-validate.sql ==========
-- PROPOSED POST-MIGRATION VALIDATION ONLY. Read-only. Do not treat as an applied migration.

select n.nspname as schema, c.relname as name, c.relkind, c.relrowsecurity as rls
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname like 'academy_%'
order by c.relname;

select table_name, column_name
from information_schema.columns
where table_schema = 'public'
  and table_name like 'academy_%'
  and column_name in ('organization_id', 'completed_at', 'linked_driver_id', 'cycle_number')
order by 1, 2;

select conrelid::regclass as table_name, conname, pg_get_constraintdef(oid) as definition
from pg_constraint
where conrelid::regclass::text like '%academy_%'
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

select grantee, table_name, privilege_type
from information_schema.role_table_grants
where table_schema = 'public'
  and table_name like 'academy_%'
order by 1, 2, 3;

select pol.polname, cls.relname, pol.polroles::regrole[] as roles
from pg_policy pol
join pg_class cls on cls.oid = pol.polrelid
where cls.relname like 'academy_%'
order by 2, 1;

select tgname, tgrelid::regclass, tgenabled
from pg_trigger
where not tgisinternal and tgrelid::regclass::text like '%academy_%'
order by 2, 1;

select p.proname, p.prosecdef as security_definer, p.proconfig
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname like 'academy_%'
order by 1;

select routine_name, grantee, privilege_type
from information_schema.routine_privileges
where routine_schema = 'public'
  and routine_name like 'academy_%'
order by 1, 2;

-- Existing production tables must still exist and must not have been rewritten by Academy.
select c.relname, c.relrowsecurity as rls
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relkind = 'r'
  and c.relname in ('organizations', 'organization_members', 'drivers', 'chauffeur_profiles')
order by 1;

-- ========== 001-academy-foundation-rollback.sql ==========
-- PROPOSED ROLLBACK ONLY. Do not execute against VL NEW or a populated environment.
-- Safe only before Academy holds live enrolments, progress or audit that must be retained.
-- If learning history exists, disable writes and archive. Do not drop.
-- Rollback touches only Academy objects created by 001-academy-foundation.sql.

begin;

drop trigger if exists academy_audit_append_only on public.academy_audit;
drop trigger if exists academy_progress_history_protect on public.academy_lesson_progress;
drop trigger if exists academy_enrolments_history_protect on public.academy_enrolments;
drop trigger if exists academy_enrolments_identity_consistency on public.academy_enrolments;
drop trigger if exists academy_learners_link_audit on public.academy_learners;
drop trigger if exists academy_learners_identity_protect on public.academy_learners;
drop trigger if exists academy_media_historical_immutable on public.academy_media;
drop trigger if exists academy_lessons_immutable on public.academy_lessons;
drop trigger if exists academy_modules_immutable on public.academy_modules;
drop trigger if exists academy_course_versions_immutable on public.academy_course_versions;
drop trigger if exists academy_courses_protect on public.academy_courses;

drop trigger if exists academy_audit_no_truncate on public.academy_audit;
drop trigger if exists academy_progress_no_truncate on public.academy_lesson_progress;
drop trigger if exists academy_enrolments_no_truncate on public.academy_enrolments;
drop trigger if exists academy_learners_no_truncate on public.academy_learners;
drop trigger if exists academy_lessons_no_truncate on public.academy_lessons;
drop trigger if exists academy_modules_no_truncate on public.academy_modules;
drop trigger if exists academy_course_versions_no_truncate on public.academy_course_versions;
drop trigger if exists academy_courses_no_truncate on public.academy_courses;
drop trigger if exists academy_media_no_truncate on public.academy_media;

drop policy if exists academy_audit_deny_client on public.academy_audit;
drop policy if exists academy_progress_deny_client on public.academy_lesson_progress;
drop policy if exists academy_enrolments_deny_client on public.academy_enrolments;
drop policy if exists academy_learners_deny_client on public.academy_learners;
drop policy if exists academy_lessons_deny_client on public.academy_lessons;
drop policy if exists academy_modules_deny_client on public.academy_modules;
drop policy if exists academy_course_versions_deny_client on public.academy_course_versions;
drop policy if exists academy_courses_deny_client on public.academy_courses;
drop policy if exists academy_media_deny_client on public.academy_media;

drop function if exists public.academy_link_learner_to_driver(uuid, uuid, uuid);
drop function if exists public.academy_lock_enrolment_identities(uuid, uuid);
drop function if exists public.academy_protect_audit();
drop function if exists public.academy_protect_progress_history();
drop function if exists public.academy_protect_enrolment_history();
drop function if exists public.academy_enforce_identity_consistency();
drop function if exists public.academy_audit_learner_driver_link();
drop function if exists public.academy_protect_learner_identity();
drop function if exists public.academy_assert_learner_driver_link(uuid, uuid, uuid);
drop function if exists public.academy_protect_historical_media();
drop function if exists public.academy_prevent_published_mutation();
drop function if exists public.academy_protect_course_row();
drop function if exists public.academy_forbid_truncate();
drop function if exists public.academy_version_is_frozen(uuid);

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
