-- LOCAL DISPOSABLE CORRECTION ONLY.
-- Extends the Phase 2A local stub so Academy can show synthetic driver names.
-- Does not ALTER live public.drivers, organizations, or organization_members.
-- Live drivers already expose first_name, last_name, name, and deleted_at.

alter table public.drivers add column if not exists first_name text;
alter table public.drivers add column if not exists last_name text;
alter table public.drivers add column if not exists name text;
alter table public.drivers add column if not exists deleted_at timestamptz;
