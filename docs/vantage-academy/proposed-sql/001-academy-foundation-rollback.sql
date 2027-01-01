-- PROPOSED ROLLBACK ONLY. Do not execute.
-- Safe only before Academy holds live enrolments, progress or audit that must be retained.
-- If learning history exists, disable writes and archive. Do not drop.

begin;

drop trigger if exists academy_audit_append_only on public.academy_audit;
drop trigger if exists academy_progress_history_protect on public.academy_lesson_progress;
drop trigger if exists academy_enrolments_identity_consistency on public.academy_enrolments;
drop trigger if exists academy_learners_identity_consistency on public.academy_learners;
drop trigger if exists academy_media_historical_immutable on public.academy_media;
drop trigger if exists academy_lessons_immutable on public.academy_lessons;
drop trigger if exists academy_modules_immutable on public.academy_modules;
drop trigger if exists academy_course_versions_immutable on public.academy_course_versions;

drop function if exists public.academy_protect_audit();
drop function if exists public.academy_protect_progress_history();
drop function if exists public.academy_enforce_identity_consistency();
drop function if exists public.academy_protect_historical_media();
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
