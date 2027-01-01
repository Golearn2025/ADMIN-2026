-- LOCAL EXECUTABLE TESTS ONLY. Do not run against VL NEW or any live project.
-- Requires 001-academy-foundation-local-stub.sql and 001-academy-foundation.sql.

\set ON_ERROR_STOP on

create or replace function pg_temp.expect_fail(p_sql text, p_label text)
returns void
language plpgsql
as $$
begin
  begin
    execute p_sql;
  exception
    when others then
      raise info 'PASS reject: % (%)', p_label, SQLERRM;
      return;
  end;
  raise exception 'FAIL expected rejection: %', p_label;
end;
$$;

create or replace function pg_temp.expect_ok(p_sql text, p_label text)
returns void
language plpgsql
as $$
begin
  execute p_sql;
  raise info 'PASS allow: %', p_label;
exception
  when others then
    raise exception 'FAIL expected success: % (%)', p_label, SQLERRM;
end;
$$;

-- Seed two organisations and drivers. No personal data.
insert into public.organizations (id) values
  ('11111111-1111-4111-8111-111111111111'),
  ('22222222-2222-4222-8222-222222222222');

insert into public.drivers (id, organization_id) values
  ('33333333-3333-4333-8333-333333333333', '11111111-1111-4111-8111-111111111111'),
  ('44444444-4444-4444-8444-444444444444', '22222222-2222-4222-8222-222222222222'),
  ('55555555-5555-4555-8555-555555555555', '11111111-1111-4111-8111-111111111111'),
  ('66666666-6666-4666-8666-666666666666', '11111111-1111-4111-8111-111111111111'),
  ('77777777-7777-4777-8777-777777777777', '11111111-1111-4111-8111-111111111111'),
  ('88888888-8888-4888-8888-888888888881', '11111111-1111-4111-8111-111111111111'),
  ('88888888-8888-4888-8888-888888888882', '11111111-1111-4111-8111-111111111111'),
  ('88888888-8888-4888-8888-888888888883', '11111111-1111-4111-8111-111111111111'),
  ('88888888-8888-4888-8888-888888888884', '11111111-1111-4111-8111-111111111111'),
  ('88888888-8888-4888-8888-888888888885', '11111111-1111-4111-8111-111111111111');

-- 1. Valid Academy record creation
insert into public.academy_media (id, organization_id, storage_key, kind, alt) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', '11111111-1111-4111-8111-111111111111', 'academy/org-a/welcome.jpg', 'image', 'Welcome'),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2', '22222222-2222-4222-8222-222222222222', 'academy/org-b/welcome.jpg', 'image', 'Welcome B');

insert into public.academy_courses (id, organization_id, code, status) values
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1', '11111111-1111-4111-8111-111111111111', 'VL-FOUNDATION', 'draft'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2', '22222222-2222-4222-8222-222222222222', 'VL-FOUNDATION', 'draft');

insert into public.academy_course_versions (
  id, organization_id, course_id, version_number, status, title, description,
  cover_media_id, category, audience, estimated_duration_minutes, required, language
) values
  (
    'cccccccc-cccc-4ccc-8ccc-ccccccccccc1',
    '11111111-1111-4111-8111-111111111111',
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
    1, 'draft', 'Foundation', 'Draft A',
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
    'Foundation', 'vl_chauffeur', 20, true, 'en-GB'
  ),
  (
    'cccccccc-cccc-4ccc-8ccc-ccccccccccc2',
    '11111111-1111-4111-8111-111111111111',
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
    2, 'draft', 'Foundation v2', 'Draft A2',
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
    'Foundation', 'vl_chauffeur', 20, true, 'en-GB'
  ),
  (
    'cccccccc-cccc-4ccc-8ccc-ccccccccccc3',
    '22222222-2222-4222-8222-222222222222',
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2',
    1, 'draft', 'Foundation B', 'Draft B',
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2',
    'Foundation', 'vl_chauffeur', 20, true, 'en-GB'
  );

update public.academy_courses
set current_draft_version_id = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1'
where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1';

insert into public.academy_modules (id, organization_id, course_version_id, title, summary, sort_order) values
  ('dddddddd-dddd-4ddd-8ddd-ddddddddddd1', '11111111-1111-4111-8111-111111111111', 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1', 'Arrival', 'Pickup', 1),
  ('dddddddd-dddd-4ddd-8ddd-ddddddddddd2', '11111111-1111-4111-8111-111111111111', 'cccccccc-cccc-4ccc-8ccc-ccccccccccc2', 'Arrival v2', 'Pickup', 1),
  ('dddddddd-dddd-4ddd-8ddd-ddddddddddd3', '22222222-2222-4222-8222-222222222222', 'cccccccc-cccc-4ccc-8ccc-ccccccccccc3', 'Arrival B', 'Pickup', 1);

insert into public.academy_lessons (
  id, organization_id, module_id, course_version_id, title, template, minutes, icon, media_id, sort_order, content
) values
  (
    'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1',
    '11111111-1111-4111-8111-111111111111',
    'dddddddd-dddd-4ddd-8ddd-ddddddddddd1',
    'cccccccc-cccc-4ccc-8ccc-ccccccccccc1',
    'Greeting', 'text', 2, 'shield',
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
    1, '{"statement":"Greet"}'::jsonb
  ),
  (
    'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2',
    '11111111-1111-4111-8111-111111111111',
    'dddddddd-dddd-4ddd-8ddd-ddddddddddd2',
    'cccccccc-cccc-4ccc-8ccc-ccccccccccc2',
    'Greeting v2', 'text', 2, 'shield',
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
    1, '{"statement":"Greet again"}'::jsonb
  );

insert into public.academy_learners (id, organization_id, display_name, status) values
  ('ffffffff-ffff-4fff-8fff-fffffffffff1', '11111111-1111-4111-8111-111111111111', 'External learner', 'active');

insert into public.academy_enrolments (
  id, organization_id, course_id, course_version_id, learner_id, cycle_number, status
) values (
  '99999999-9999-4999-8999-999999999991',
  '11111111-1111-4111-8111-111111111111',
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
  'cccccccc-cccc-4ccc-8ccc-ccccccccccc1',
  'ffffffff-ffff-4fff-8fff-fffffffffff1',
  1, 'active'
);

insert into public.academy_lesson_progress (
  id, organization_id, enrolment_id, lesson_id, course_version_id, status, selected_answer_id, last_result_correct
) values (
  '99999999-9999-4999-8999-999999999992',
  '11111111-1111-4111-8111-111111111111',
  '99999999-9999-4999-8999-999999999991',
  'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1',
  'cccccccc-cccc-4ccc-8ccc-ccccccccccc1',
  'in_progress', 'a1', false
);

insert into public.academy_audit (organization_id, action, object_type, object_id)
values (
  '11111111-1111-4111-8111-111111111111',
  'enrolment.created',
  'academy_enrolment',
  '99999999-9999-4999-8999-999999999991'
);

do $$
begin
  if (select count(*) from public.academy_lessons) <> 2 then
    raise exception 'FAIL valid Academy record creation';
  end if;
  raise info 'PASS 1 valid Academy record creation';
end
$$;

-- 2. Cross-organization reference rejection
select pg_temp.expect_fail(
  $sql$
    insert into public.academy_course_versions (
      organization_id, course_id, version_number, status, title, category, audience, estimated_duration_minutes
    ) values (
      '22222222-2222-4222-8222-222222222222',
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
      9, 'draft', 'Cross org', 'Foundation', 'vl_chauffeur', 10
    )
  $sql$,
  '2 cross-organization course version'
);

select pg_temp.expect_fail(
  $sql$
    insert into public.academy_lessons (
      organization_id, module_id, course_version_id, title, template, minutes, sort_order
    ) values (
      '11111111-1111-4111-8111-111111111111',
      'dddddddd-dddd-4ddd-8ddd-ddddddddddd3',
      'cccccccc-cccc-4ccc-8ccc-ccccccccccc3',
      'Wrong org lesson', 'text', 2, 2
    )
  $sql$,
  '2 cross-organization lesson parent'
);

select pg_temp.expect_fail(
  $sql$
    insert into public.academy_enrolments (
      organization_id, course_id, course_version_id, driver_id, cycle_number, status
    ) values (
      '11111111-1111-4111-8111-111111111111',
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
      'cccccccc-cccc-4ccc-8ccc-ccccccccccc1',
      '44444444-4444-4444-8444-444444444444',
      1, 'active'
    )
  $sql$,
  '2 cross-organization driver enrolment'
);

select pg_temp.expect_fail(
  $sql$
    update public.academy_media
    set organization_id = '22222222-2222-4222-8222-222222222222'
    where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1'
  $sql$,
  '2 cross-organization media update'
);

-- Publish version 1 of org A. Educational content is now frozen.
update public.academy_course_versions
set status = 'published',
    published_at = now(),
    content_hash = 'hash-v1',
    updated_at = now()
where id = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1';

update public.academy_courses
set status = 'published',
    current_published_version_id = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1',
    current_draft_version_id = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc2'
where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1';

-- 3. Published lesson modification rejection
select pg_temp.expect_fail(
  $sql$
    update public.academy_lessons
    set title = 'Changed published lesson'
    where id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1'
  $sql$,
  '3 published lesson modification'
);

-- 4. Published lesson reassignment rejection
select pg_temp.expect_fail(
  $sql$
    update public.academy_lessons
    set module_id = 'dddddddd-dddd-4ddd-8ddd-ddddddddddd2',
        course_version_id = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc2'
    where id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1'
  $sql$,
  '4 published lesson reassignment to draft'
);

select pg_temp.expect_fail(
  $sql$
    update public.academy_lessons
    set module_id = 'dddddddd-dddd-4ddd-8ddd-ddddddddddd1',
        course_version_id = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1'
    where id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2'
  $sql$,
  '4 draft lesson reassignment into published version'
);

-- 5. Published module reassignment rejection
select pg_temp.expect_fail(
  $sql$
    update public.academy_modules
    set course_version_id = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc2'
    where id = 'dddddddd-dddd-4ddd-8ddd-ddddddddddd1'
  $sql$,
  '5 published module reassignment'
);

select pg_temp.expect_fail(
  $sql$
    delete from public.academy_lessons
    where id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1'
  $sql$,
  '5 published lesson delete'
);

select pg_temp.expect_fail(
  $sql$
    delete from public.academy_modules
    where id = 'dddddddd-dddd-4ddd-8ddd-ddddddddddd1'
  $sql$,
  '5 published module delete'
);

-- 6. Published version mutation rejection
select pg_temp.expect_fail(
  $sql$
    update public.academy_course_versions
    set title = 'Rewritten published title'
    where id = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1'
  $sql$,
  '6 published version title mutation'
);

select pg_temp.expect_fail(
  $sql$
    update public.academy_course_versions
    set status = 'draft', published_at = null, content_hash = null
    where id = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1'
  $sql$,
  '6 published version status rollback to draft'
);

select pg_temp.expect_fail(
  $sql$
    delete from public.academy_course_versions
    where id = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1'
  $sql$,
  '6 published version delete'
);

select pg_temp.expect_fail(
  $sql$
    update public.academy_media
    set alt = 'Changed historical alt'
    where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1'
  $sql$,
  '6 published media mutation'
);

select pg_temp.expect_ok(
  $sql$
    update public.academy_course_versions
    set status = 'superseded', updated_at = now()
    where id = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1'
  $sql$,
  '6 published version may be superseded without content change'
);

-- Restore published so later enrolment tests still have a frozen historical version.
-- Superseded remains frozen, which is the intended historical state after a new draft exists.
-- Keep superseded. New enrolments in this suite use the still-draft? Enrolment already points at v1.

-- Complete progress and enrolment
update public.academy_lesson_progress
set status = 'completed',
    selected_answer_id = 'a1',
    last_result_correct = true,
    completed_at = now(),
    updated_at = now()
where id = '99999999-9999-4999-8999-999999999992';

update public.academy_enrolments
set status = 'completed',
    completed_at = now(),
    updated_at = now()
where id = '99999999-9999-4999-8999-999999999991';

-- 7. Completed progress modification rejection
select pg_temp.expect_fail(
  $sql$
    update public.academy_lesson_progress
    set selected_answer_id = 'changed', last_result_correct = false
    where id = '99999999-9999-4999-8999-999999999992'
  $sql$,
  '7 completed progress modification'
);

select pg_temp.expect_fail(
  $sql$
    update public.academy_lesson_progress
    set status = 'in_progress', completed_at = null
    where id = '99999999-9999-4999-8999-999999999992'
  $sql$,
  '7 completed progress reopen'
);

select pg_temp.expect_fail(
  $sql$
    delete from public.academy_lesson_progress
    where id = '99999999-9999-4999-8999-999999999992'
  $sql$,
  '7 completed progress delete'
);

insert into public.academy_enrolments (
  id, organization_id, course_id, course_version_id, driver_id, cycle_number, status
) values (
  '99999999-9999-4999-8999-999999999997',
  '11111111-1111-4111-8111-111111111111',
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
  'cccccccc-cccc-4ccc-8ccc-ccccccccccc1',
  '77777777-7777-4777-8777-777777777777',
  1, 'active'
);

insert into public.academy_lesson_progress (
  id, organization_id, enrolment_id, lesson_id, course_version_id, status
) values (
  '99999999-9999-4999-8999-999999999998',
  '11111111-1111-4111-8111-111111111111',
  '99999999-9999-4999-8999-999999999997',
  'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1',
  'cccccccc-cccc-4ccc-8ccc-ccccccccccc1',
  'in_progress'
);

update public.academy_enrolments
set status = 'withdrawn', updated_at = now()
where id = '99999999-9999-4999-8999-999999999997';

select pg_temp.expect_fail(
  $sql$
    update public.academy_lesson_progress
    set status = 'completed', completed_at = now(), updated_at = now()
    where id = '99999999-9999-4999-8999-999999999998'
  $sql$,
  '7 progress update rejected after enrolment withdrawal'
);

select pg_temp.expect_fail(
  $sql$
    insert into public.academy_lesson_progress (
      organization_id, enrolment_id, lesson_id, course_version_id, status
    ) values (
      '11111111-1111-4111-8111-111111111111',
      '99999999-9999-4999-8999-999999999997',
      'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1',
      'cccccccc-cccc-4ccc-8ccc-ccccccccccc1',
      'in_progress'
    )
  $sql$,
  '7 progress insert rejected after enrolment withdrawal'
);

-- 8. Completed enrollment reopening rejection
select pg_temp.expect_fail(
  $sql$
    update public.academy_enrolments
    set status = 'active', completed_at = null
    where id = '99999999-9999-4999-8999-999999999991'
  $sql$,
  '8 completed enrollment reopen'
);

select pg_temp.expect_fail(
  $sql$
    update public.academy_enrolments
    set learner_id = null, driver_id = '33333333-3333-4333-8333-333333333333'
    where id = '99999999-9999-4999-8999-999999999991'
  $sql$,
  '8 completed enrollment identity reassignment'
);

select pg_temp.expect_fail(
  $sql$
    delete from public.academy_enrolments
    where id = '99999999-9999-4999-8999-999999999991'
  $sql$,
  '8 completed enrollment delete'
);

-- 9. Duplicate active enrollment rejection
insert into public.academy_enrolments (
  id, organization_id, course_id, course_version_id, driver_id, cycle_number, status
) values (
  '99999999-9999-4999-8999-999999999993',
  '11111111-1111-4111-8111-111111111111',
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
  'cccccccc-cccc-4ccc-8ccc-ccccccccccc1',
  '33333333-3333-4333-8333-333333333333',
  1, 'active'
);

select pg_temp.expect_fail(
  $sql$
    insert into public.academy_enrolments (
      organization_id, course_id, course_version_id, driver_id, cycle_number, status
    ) values (
      '11111111-1111-4111-8111-111111111111',
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
      'cccccccc-cccc-4ccc-8ccc-ccccccccccc1',
      '33333333-3333-4333-8333-333333333333',
      2, 'active'
    )
  $sql$,
  '9 duplicate active driver enrollment'
);

select pg_temp.expect_fail(
  $sql$
    insert into public.academy_enrolments (
      organization_id, course_id, course_version_id, driver_id, cycle_number, status
    ) values (
      '11111111-1111-4111-8111-111111111111',
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
      'cccccccc-cccc-4ccc-8ccc-ccccccccccc1',
      '33333333-3333-4333-8333-333333333333',
      1, 'invited'
    )
  $sql$,
  '9 duplicate driver cycle enrollment'
);

-- 11-13 conversion while a second learner still has an active path
insert into public.academy_learners (id, organization_id, display_name, status) values
  ('ffffffff-ffff-4fff-8fff-fffffffffff2', '11111111-1111-4111-8111-111111111111', 'Active external learner', 'active');

insert into public.academy_enrolments (
  id, organization_id, course_id, course_version_id, learner_id, cycle_number, status
) values (
  '99999999-9999-4999-8999-999999999994',
  '11111111-1111-4111-8111-111111111111',
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
  'cccccccc-cccc-4ccc-8ccc-ccccccccccc1',
  'ffffffff-ffff-4fff-8fff-fffffffffff2',
  1, 'active'
);

select pg_temp.expect_fail(
  $sql$
    select public.academy_link_learner_to_driver(
      '11111111-1111-4111-8111-111111111111',
      'ffffffff-ffff-4fff-8fff-fffffffffff2',
      '44444444-4444-4444-8444-444444444444'
    )
  $sql$,
  '11 cross-organization conversion'
);

select public.academy_link_learner_to_driver(
  '11111111-1111-4111-8111-111111111111',
  'ffffffff-ffff-4fff-8fff-fffffffffff1',
  '55555555-5555-4555-8555-555555555555'
);

-- 12. Repeated conversion requests
select public.academy_link_learner_to_driver(
  '11111111-1111-4111-8111-111111111111',
  'ffffffff-ffff-4fff-8fff-fffffffffff1',
  '55555555-5555-4555-8555-555555555555'
);

select pg_temp.expect_fail(
  $sql$
    select public.academy_link_learner_to_driver(
      '11111111-1111-4111-8111-111111111111',
      'ffffffff-ffff-4fff-8fff-fffffffffff1',
      '33333333-3333-4333-8333-333333333333'
    )
  $sql$,
  '12 conversion reassignment'
);

-- 13. Historical record preservation
do $$
declare
  enrolment_learner uuid;
  progress_status text;
  linked uuid;
  audit_count integer;
begin
  select learner_id into enrolment_learner
  from public.academy_enrolments
  where id = '99999999-9999-4999-8999-999999999991';
  select status into progress_status
  from public.academy_lesson_progress
  where id = '99999999-9999-4999-8999-999999999992';
  select linked_driver_id into linked
  from public.academy_learners
  where id = 'ffffffff-ffff-4fff-8fff-fffffffffff1';
  select count(*) into audit_count
  from public.academy_audit
  where action = 'learner.linked_to_driver'
    and object_id = 'ffffffff-ffff-4fff-8fff-fffffffffff1';

  if enrolment_learner is distinct from 'ffffffff-ffff-4fff-8fff-fffffffffff1' then
    raise exception 'FAIL historical enrolment identity changed';
  end if;
  if progress_status is distinct from 'completed' then
    raise exception 'FAIL historical progress changed';
  end if;
  if linked is distinct from '55555555-5555-4555-8555-555555555555' then
    raise exception 'FAIL conversion did not keep linked_driver_id';
  end if;
  if audit_count <> 1 then
    raise exception 'FAIL conversion audit is not idempotent, count=%', audit_count;
  end if;
  raise info 'PASS 11-13 conversion, repeat conversion and historical preservation';
end
$$;

select pg_temp.expect_fail(
  $sql$
    insert into public.academy_enrolments (
      organization_id, course_id, course_version_id, learner_id, cycle_number, status
    ) values (
      '11111111-1111-4111-8111-111111111111',
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
      'cccccccc-cccc-4ccc-8ccc-ccccccccccc1',
      'ffffffff-ffff-4fff-8fff-fffffffffff1',
      2, 'active'
    )
  $sql$,
  '11 converted learner cannot open a new learner enrolment'
);

select pg_temp.expect_fail(
  $sql$
    insert into public.academy_enrolments (
      organization_id, course_id, course_version_id, driver_id, cycle_number, status
    ) values (
      '11111111-1111-4111-8111-111111111111',
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
      'cccccccc-cccc-4ccc-8ccc-ccccccccccc1',
      '55555555-5555-4555-8555-555555555555',
      1, 'completed'
    )
  $sql$,
  '13 converted person cannot receive duplicate cycle credit'
);

-- Convert the learner who still has an active path. The driver has no conflicting enrolment.
select public.academy_link_learner_to_driver(
  '11111111-1111-4111-8111-111111111111',
  'ffffffff-ffff-4fff-8fff-fffffffffff2',
  '66666666-6666-4666-8666-666666666666'
);

select pg_temp.expect_ok(
  $sql$
    update public.academy_enrolments
    set updated_at = now()
    where id = '99999999-9999-4999-8999-999999999994'
      and learner_id = 'ffffffff-ffff-4fff-8fff-fffffffffff2'
      and status = 'active'
  $sql$,
  '11 existing learner enrolment stays usable after conversion'
);

select pg_temp.expect_fail(
  $sql$
    insert into public.academy_enrolments (
      organization_id, course_id, course_version_id, driver_id, cycle_number, status
    ) values (
      '11111111-1111-4111-8111-111111111111',
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
      'cccccccc-cccc-4ccc-8ccc-ccccccccccc1',
      '66666666-6666-4666-8666-666666666666',
      2, 'active'
    )
  $sql$,
  '11 new driver enrolment blocked while historical learner path is still active'
);

select pg_temp.expect_ok(
  $sql$
    update public.academy_enrolments
    set status = 'completed',
        completed_at = now(),
        updated_at = now()
    where id = '99999999-9999-4999-8999-999999999994'
      and learner_id = 'ffffffff-ffff-4fff-8fff-fffffffffff2'
  $sql$,
  '11 converted person completes the existing learner enrolment'
);

select pg_temp.expect_ok(
  $sql$
    insert into public.academy_enrolments (
      organization_id, course_id, course_version_id, driver_id, cycle_number, status
    ) values (
      '11111111-1111-4111-8111-111111111111',
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
      'cccccccc-cccc-4ccc-8ccc-ccccccccccc1',
      '66666666-6666-4666-8666-666666666666',
      2, 'active'
    )
  $sql$,
  '11 recertification after completed learner path uses a new driver cycle'
);

-- Conflicting existing enrolments reject conversion and leave both records untouched.
insert into public.academy_learners (id, organization_id, display_name, status) values
  ('ffffffff-ffff-4fff-8fff-fffffffffff3', '11111111-1111-4111-8111-111111111111', 'Conflict learner', 'active');

insert into public.academy_enrolments (
  id, organization_id, course_id, course_version_id, learner_id, cycle_number, status
) values (
  '99999999-9999-4999-8999-999999999996',
  '11111111-1111-4111-8111-111111111111',
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
  'cccccccc-cccc-4ccc-8ccc-ccccccccccc1',
  'ffffffff-ffff-4fff-8fff-fffffffffff3',
  1, 'active'
);

select pg_temp.expect_fail(
  $sql$
    select public.academy_link_learner_to_driver(
      '11111111-1111-4111-8111-111111111111',
      'ffffffff-ffff-4fff-8fff-fffffffffff3',
      '33333333-3333-4333-8333-333333333333'
    )
  $sql$,
  '11 conversion rejected when learner and driver enrolments conflict'
);

do $$
declare
  learner_link uuid;
  learner_enrolments integer;
  driver_enrolments integer;
begin
  select linked_driver_id into learner_link
  from public.academy_learners
  where id = 'ffffffff-ffff-4fff-8fff-fffffffffff3';
  select count(*) into learner_enrolments
  from public.academy_enrolments
  where id = '99999999-9999-4999-8999-999999999996';
  select count(*) into driver_enrolments
  from public.academy_enrolments
  where id = '99999999-9999-4999-8999-999999999993';
  if learner_link is not null then
    raise exception 'FAIL conflicting conversion linked the learner';
  end if;
  if learner_enrolments <> 1 or driver_enrolments <> 1 then
    raise exception 'FAIL conflicting conversion changed enrolment records';
  end if;
  raise info 'PASS 11 conflicting conversion preserved both enrolment records';
end
$$;

-- Recertification after the original learner path is completed uses a new cycle on drivers.id.
-- The first converted learner already completed cycle 1, so cycle 2 on the linked driver is the recertification path.
select pg_temp.expect_ok(
  $sql$
    insert into public.academy_enrolments (
      id, organization_id, course_id, course_version_id, driver_id, cycle_number, status
    ) values (
      '99999999-9999-4999-8999-999999999995',
      '11111111-1111-4111-8111-111111111111',
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
      'cccccccc-cccc-4ccc-8ccc-ccccccccccc1',
      '55555555-5555-4555-8555-555555555555',
      2, 'active'
    )
  $sql$,
  '13 recertification uses a new driver cycle and keeps learner history'
);

-- Direct linked_driver_id writes must follow the same conversion rules.
insert into public.academy_learners (id, organization_id, display_name, status) values
  ('ffffffff-ffff-4fff-8fff-fffffffffff4', '11111111-1111-4111-8111-111111111111', 'Bypass learner', 'active'),
  ('ffffffff-ffff-4fff-8fff-fffffffffff5', '11111111-1111-4111-8111-111111111111', 'Direct link learner', 'active');

insert into public.academy_enrolments (
  id, organization_id, course_id, course_version_id, learner_id, cycle_number, status
) values (
  '99999999-9999-4999-8999-999999999971',
  '11111111-1111-4111-8111-111111111111',
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
  'cccccccc-cccc-4ccc-8ccc-ccccccccccc1',
  'ffffffff-ffff-4fff-8fff-fffffffffff4',
  1, 'active'
);

select pg_temp.expect_fail(
  $sql$
    update public.academy_learners
    set linked_driver_id = '33333333-3333-4333-8333-333333333333',
        updated_at = now()
    where id = 'ffffffff-ffff-4fff-8fff-fffffffffff4'
  $sql$,
  'direct linked_driver_id update cannot bypass conversion conflicts'
);

select pg_temp.expect_fail(
  $sql$
    insert into public.academy_learners (
      id, organization_id, linked_driver_id, display_name, status
    ) values (
      'ffffffff-ffff-4fff-8fff-fffffffffff6',
      '11111111-1111-4111-8111-111111111111',
      '44444444-4444-4444-8444-444444444444',
      'Cross org insert link',
      'active'
    )
  $sql$,
  'direct linked_driver_id insert cannot bypass organisation checks'
);

select pg_temp.expect_ok(
  $sql$
    update public.academy_learners
    set linked_driver_id = '88888888-8888-4888-8888-888888888884',
        updated_at = now()
    where id = 'ffffffff-ffff-4fff-8fff-fffffffffff5'
  $sql$,
  'direct linked_driver_id update uses conversion integrity rules'
);

do $$
declare
  audit_count integer;
begin
  select count(*) into audit_count
  from public.academy_audit
  where action = 'learner.linked_to_driver'
    and object_id = 'ffffffff-ffff-4fff-8fff-fffffffffff5';
  if audit_count <> 1 then
    raise exception 'FAIL direct conversion audit count=%', audit_count;
  end if;
  raise info 'PASS direct conversion wrote one audit event';
end
$$;

select pg_temp.expect_fail(
  $sql$
    insert into public.academy_enrolments (
      organization_id, course_id, course_version_id, learner_id, cycle_number, status, completed_at
    ) values (
      '11111111-1111-4111-8111-111111111111',
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
      'cccccccc-cccc-4ccc-8ccc-ccccccccccc1',
      'ffffffff-ffff-4fff-8fff-fffffffffff5',
      2, 'completed', now()
    )
  $sql$,
  'new learner enrolment after conversion is rejected regardless of status'
);

select public.academy_link_learner_to_driver(
  '11111111-1111-4111-8111-111111111111',
  'ffffffff-ffff-4fff-8fff-fffffffffff4',
  '88888888-8888-4888-8888-888888888885'
);

select pg_temp.expect_ok(
  $sql$
    update public.academy_enrolments
    set updated_at = now()
    where id = '99999999-9999-4999-8999-999999999971'
      and learner_id = 'ffffffff-ffff-4fff-8fff-fffffffffff4'
      and status = 'active'
  $sql$,
  'historical learner enrolment remains usable after conversion'
);

-- 14. Unauthorized database operations
select pg_temp.expect_fail(
  $sql$
    update public.academy_audit set action = 'tamper'
  $sql$,
  '14 audit update rejected even for table owner'
);

select pg_temp.expect_fail('truncate public.academy_lesson_progress', '14 table owner truncate blocked by trigger');

grant execute on function pg_temp.expect_fail(text, text) to authenticated, anon, service_role;
grant execute on function pg_temp.expect_ok(text, text) to authenticated, anon, service_role;

set role authenticated;
select pg_temp.expect_fail('select count(*) from public.academy_courses', '14 authenticated select');
select pg_temp.expect_fail(
  $sql$
    insert into public.academy_audit (organization_id, action, object_type, object_id)
    values ('11111111-1111-4111-8111-111111111111', 'x', 'y', '99999999-9999-4999-8999-999999999991')
  $sql$,
  '14 authenticated insert'
);
reset role;

set role anon;
select pg_temp.expect_fail('select count(*) from public.academy_enrolments', '14 anon select');
reset role;

-- 15. Service role permission boundaries
set role service_role;
select pg_temp.expect_ok('select count(*) from public.academy_courses', '15 service_role select');
select pg_temp.expect_ok(
  $sql$
    select public.academy_link_learner_to_driver(
      '11111111-1111-4111-8111-111111111111',
      'ffffffff-ffff-4fff-8fff-fffffffffff1',
      '55555555-5555-4555-8555-555555555555'
    )
  $sql$,
  '15 service_role conversion remains idempotent'
);
select pg_temp.expect_fail(
  $sql$
    update public.academy_learners
    set linked_driver_id = '33333333-3333-4333-8333-333333333333',
        updated_at = now()
    where id = 'ffffffff-ffff-4fff-8fff-fffffffffff3'
  $sql$,
  '15 service_role direct linked_driver_id update cannot bypass conversion conflicts'
);
select pg_temp.expect_fail('truncate public.academy_audit', '15 service_role truncate');
select pg_temp.expect_fail(
  'delete from public.academy_lesson_progress where id = ''99999999-9999-4999-8999-999999999992''',
  '15 service_role progress delete'
);
select pg_temp.expect_fail(
  'delete from public.academy_enrolments where id = ''99999999-9999-4999-8999-999999999991''',
  '15 service_role enrolment delete'
);
select pg_temp.expect_fail(
  'update public.academy_audit set action = ''tamper''',
  '15 service_role audit update'
);
select pg_temp.expect_fail(
  $sql$
    update public.academy_lessons
    set title = 'service_role rewrite'
    where id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1'
  $sql$,
  '15 service_role published lesson mutation'
);
reset role;

do $$
begin
  raise info 'PASS SQL assertion suite completed';
end
$$;
