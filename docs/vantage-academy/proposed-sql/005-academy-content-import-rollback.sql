-- Rollback for 005-academy-content-import.sql. Run only with owner approval.
-- Restores the schema left by 004. Never deletes courses, lessons, media, audit or idempotency rows.
--
-- Procedure:
-- 1. Stop editing in Academy Studio.
-- 2. If lessons using the new format exist, export the course first (Import Content > Export JSON).
-- 3. Run this file. It refuses while such lessons exist, so no content is lost or hidden.
--    In that case prefer a forward fix. Removing imported draft lessons is a separate owner decision.
-- 4. The Admin server detects the missing function and pauses import and programme edits.

begin;
set local lock_timeout = '5s';
lock table public.academy_course_versions, public.academy_modules, public.academy_lessons in share row exclusive mode;

do $$
begin
  if to_regprocedure('public.academy_content_schema_version()') is null then
    raise exception 'Academy content import migration is not applied';
  end if;
  if exists (select 1 from public.academy_lessons
             where template in ('final_assessment', 'certificate_presentation')
                or (template = 'image' and media_id is null)
                or content ? 'questionRefs') then
    raise exception 'Rollback refused: lessons use the new format. Export them and choose a forward fix';
  end if;
end;
$$;

drop trigger academy_course_versions_publication on public.academy_course_versions;
drop trigger academy_lessons_bank_insert on public.academy_lessons;
drop trigger academy_lessons_bank_update on public.academy_lessons;
drop trigger academy_lessons_bank_delete on public.academy_lessons;
drop trigger academy_lessons_draft_guard on public.academy_lessons;
drop trigger academy_modules_draft_guard on public.academy_modules;

drop function public.academy_apply_import(uuid, uuid, uuid, text, text, jsonb, jsonb);
drop function public.academy_save_draft(uuid, uuid, uuid, jsonb);
drop function public.academy_write_draft(uuid, uuid, uuid, jsonb, boolean);
drop function public.academy_assert_admin(uuid, uuid);
drop function public.academy_enforce_publication();
drop function public.academy_publication_blockers(uuid, uuid);
drop function public.academy_check_question_bank();
drop function public.academy_assert_question_bank(uuid);
drop function public.academy_guard_draft_content();
drop function public.academy_content_schema_version();

drop index public.academy_lessons_programme_uidx;
drop index public.academy_lessons_content_id_uidx;

alter table public.academy_lessons
  drop constraint academy_lessons_content_check,
  drop constraint academy_lessons_image_media_check,
  add constraint academy_lessons_image_media_check check (template <> 'image' or media_id is not null),
  drop constraint academy_lessons_template_check,
  add constraint academy_lessons_template_check check (template in (
    'text', 'image', 'do_dont', 'interactive_scenario', 'conversation_simulation',
    'interactive_checklist', 'process_timeline', 'rules_policy', 'knowledge_check'
  ));

notify pgrst, 'reload schema';
commit;
