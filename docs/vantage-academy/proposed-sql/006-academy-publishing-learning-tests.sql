-- Tests for 006-academy-publishing-learning.sql. Run only with owner approval.
-- Requires the migration, one administrator, one Media Library photograph and one driver with sign-in.
-- Everything runs in one transaction that is always rolled back. Existing rows are only read.
-- Any failure raises an exception; success ends with the final select.

begin;
set local lock_timeout = '3s';
set local statement_timeout = '60s';

create function pg_temp.ok(p boolean, label text) returns void language plpgsql as $$
begin
  if p is not true then raise exception 'FAIL: %', label; end if;
  raise notice 'PASS: %', label;
end $$;

create function pg_temp.fails(p_sql text, p_pattern text, label text) returns void language plpgsql as $$
begin
  begin
    execute p_sql;
    set constraints all immediate;
  exception when others then
    if sqlerrm !~* p_pattern then raise exception 'FAIL: % (unexpected error: %)', label, sqlerrm; end if;
    raise notice 'PASS: %', label;
    return;
  end;
  raise exception 'FAIL: % (was accepted)', label;
end $$;

create function pg_temp.state(v uuid) returns jsonb language sql as $$
  select jsonb_build_object('exact', true,
    'version_updated_at', (select updated_at from public.academy_course_versions where id = v),
    'modules', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'title', title, 'summary', summary, 'sort_order', sort_order)) from public.academy_modules where course_version_id = v), '[]'),
    'lessons', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'updated_at', updated_at)) from public.academy_lessons where course_version_id = v), '[]'))
$$;

create function pg_temp.fingerprint() returns text language sql as $$
  select md5(concat_ws('|',
    (select string_agg(to_jsonb(c)::text, ',' order by id) from public.academy_courses c where code not like 'ZZ-TEST-006%'),
    (select string_agg(to_jsonb(v)::text, ',' order by v.id) from public.academy_course_versions v join public.academy_courses c on c.id = v.course_id where c.code not like 'ZZ-TEST-006%'),
    (select string_agg(to_jsonb(t)::text, ',' order by t.id) from public.academy_modules t join public.academy_course_versions v on v.id = t.course_version_id join public.academy_courses c on c.id = v.course_id where c.code not like 'ZZ-TEST-006%'),
    (select string_agg(to_jsonb(t)::text, ',' order by t.id) from public.academy_lessons t join public.academy_course_versions v on v.id = t.course_version_id join public.academy_courses c on c.id = v.course_id where c.code not like 'ZZ-TEST-006%'),
    (select string_agg(to_jsonb(t)::text, ',' order by id) from public.academy_media t)))
$$;

create function pg_temp.lesson(i uuid, m uuid, n int, t text, c jsonb, media uuid default null) returns jsonb language sql as $$
  select jsonb_build_object('id', i, 'op', 'add', 'module_id', m, 'title', 'Lesson ' || n, 'template', t, 'minutes', 2, 'sort_order', n, 'media_id', media, 'content', c)
$$;

do $$
declare
  org uuid; actor uuid; media uuid; drv uuid; drv_auth uuid; org2 uuid; admin2 uuid; before_fp text;
  course uuid; ver uuid; ver2 uuid; m1 uuid; m2 uuid; course2 uuid; ver3 uuid; m3 uuid;
  l1 uuid := gen_random_uuid(); l2 uuid := gen_random_uuid(); l3 uuid := gen_random_uuid(); l4 uuid := gen_random_uuid(); l5 uuid := gen_random_uuid();
  learner uuid := gen_random_uuid(); who uuid := gen_random_uuid(); e1 uuid; e2 uuid; e3 uuid; e4 uuid;
  q1 jsonb := '{"id":"Q1","moduleKey":"m","moduleTitle":"M","text":"One?","options":[{"id":"a","label":"A"},{"id":"b","label":"B"}],"correctOptionId":"a","explanation":"E","critical":false,"practice":true,"status":"draft","version":1}';
  q2 jsonb; q3 jsonb; bank jsonb; res jsonb; people jsonb; stale jsonb;
  pub constant text := 'select public.academy_publish_version(%L,%L,%L,%L,%L)';
  nd constant text := 'select public.academy_create_version_draft(%L,%L,%L,%L)';
  en constant text := 'select public.academy_enrol(%L,%L,%L,%L,%L,%L)';
  pr constant text := 'select public.academy_record_progress(%L,%L,%L,%L,%L,%L,%L)';
begin
  perform pg_temp.ok((select count(*) from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and relname like 'academy\_%') = 13, 'still 13 Academy tables');
  perform pg_temp.ok(not exists (
    select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'academy\_%'
      and (has_function_privilege('anon', p.oid, 'EXECUTE') or has_function_privilege('authenticated', p.oid, 'EXECUTE') or p.prosecdef)),
    'no client-executable or definer Academy functions');
  perform pg_temp.ok(not exists (
    select 1 from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and relname like 'academy\_%'
      and (not relrowsecurity or has_table_privilege('authenticated', oid, 'SELECT,INSERT,UPDATE,DELETE'))),
    'tables stay closed to clients');

  select md.organization_id, md.id, om.user_id into org, media, actor
  from public.academy_media md join public.organization_members om
    on (om.organization_id = md.organization_id and om.role in ('root', 'owner', 'admin')) or om.role = 'root' limit 1;
  select id, auth_user_id into drv, drv_auth from public.drivers
  where organization_id = org and deleted_at is null and auth_user_id is not null and coalesce(status, '') <> 'inactive' limit 1;
  perform pg_temp.ok(org is not null and drv is not null, 'fixture administrator, photograph and driver exist');
  select om.organization_id, om.user_id into org2, admin2 from public.organization_members om
  where om.role in ('owner', 'admin') and om.organization_id <> org
    and not exists (select 1 from public.organization_members x where x.user_id = om.user_id and (x.role = 'root' or x.organization_id = org)) limit 1;
  before_fp := pg_temp.fingerprint();

  set local role service_role;
  perform pg_temp.ok(public.academy_lifecycle_schema_version() = 1, 'schema version');
  insert into public.academy_learners (id, organization_id, auth_user_id, display_name) values (learner, org, who, 'Test learner');

  res := public.academy_create_draft_course(org, actor, 'test-006-create', 'ZZ-TEST-006', 'Test course', '', null, 'Test', 'vl_chauffeur', 10, false, 'en-GB',
    '[{"title":"Module one"},{"title":"Module two"}]');
  course := (res ->> 'course_id')::uuid; ver := (res ->> 'version_id')::uuid;
  m1 := (res #>> '{module_ids,0}')::uuid; m2 := (res #>> '{module_ids,1}')::uuid;

  -- Blockers.
  perform pg_temp.fails(format(pub, org, actor, course, ver, pg_temp.state(ver)), 'no lessons.*modules are incomplete', 'empty course and modules block');
  q2 := q1 || '{"id":"Q2","options":[{"id":"c","label":"C"},{"id":"d","label":"D"}],"correctOptionId":"c"}';
  q3 := q1 || '{"id":"Q3","practice":false,"critical":true}';
  bank := jsonb_build_object('config', '{"questionCount":1,"criticalCount":1}'::jsonb, 'questions', jsonb_build_array(q1, q2, q3));
  perform public.academy_save_draft(org, actor, ver, jsonb_build_object('expected', pg_temp.state(ver), 'lessons', jsonb_build_array(
    pg_temp.lesson(l1, m1, 1, 'image', '{"meta":{"contentId":"T-1","temporaryPhoto":{"asset":"welcome"},"review":[{"id":"r1","status":"open"}]}}'),
    pg_temp.lesson(l2, m1, 2, 'knowledge_check', '{"practice":null,"questionRefs":["Q1","Q2"],"meta":{"contentId":"T-2"}}'),
    pg_temp.lesson(l3, m2, 1, 'final_assessment', jsonb_build_object('assessment', bank)),
    pg_temp.lesson(l4, m2, 2, 'certificate_presentation', '{"certificate":{"programmeTitle":"T","programmeVersion":"1","validityMonths":12,"signatoryTitle":"S","approved":false}}'))));
  perform pg_temp.fails(format(pub, org, actor, course, ver, pg_temp.state(ver)),
    'lessons are incomplete.*permanent photograph.*review points.*exam rules are incomplete.*certificate settings are not approved', 'every blocker is reported');
  update public.academy_lessons set media_id = media, content = '{"body":"x","meta":{"contentId":"T-1","review":[{"id":"r1","status":"confirmed"}]}}' where id = l1;
  update public.academy_lessons set content = jsonb_set(content, '{assessment,config}', '{"questionCount":1,"criticalCount":1,"passMarkPercent":90,"timeLimitMinutes":10,"maxAttempts":3,"retryDelayHours":0}') where id = l3;
  update public.academy_lessons set content = jsonb_set(content, '{certificate,approved}', 'true') where id = l4;
  perform pg_temp.fails(format(pub, org, actor, course, ver, pg_temp.state(ver)), 'approved exam questions', 'unapproved questions block');
  stale := pg_temp.state(ver);
  update public.academy_lessons set content = jsonb_set(content, '{assessment,questions,2,status}', '"approved"') where id = l3;
  set constraints all immediate;
  set constraints all deferred;

  -- Authorisation, concurrency, bypass.
  people := jsonb_build_array(jsonb_build_object('learner_id', learner), jsonb_build_object('driver_id', drv), jsonb_build_object('learner_id', learner));
  perform pg_temp.fails(format(en, org, actor, course, ver, people, false), 'current published version', 'cannot enrol on a draft');
  perform pg_temp.fails(format(pub, org, gen_random_uuid(), course, ver, pg_temp.state(ver)), 'not authorised', 'unknown actor rejected');
  if admin2 is not null then
    perform pg_temp.fails(format(pub, org, admin2, course, ver, pg_temp.state(ver)), 'not authorised', 'foreign admin rejected');
    perform pg_temp.fails(format(pub, org2, admin2, course, ver, pg_temp.state(ver)), 'not found', 'foreign course hidden');
  end if;
  perform pg_temp.fails(format(pub, org, actor, course, ver, stale), 'changed in another window', 'stale publication rejected');
  perform pg_temp.fails(format('update public.academy_course_versions set status=''published'', published_at=now(), content_hash=''h'' where id=%L', ver), 'publishing command', 'direct publication rejected');
  perform pg_temp.fails(format('update public.academy_courses set status=''published'' where id=%L', course), 'publishing command', 'direct course status change rejected');

  res := public.academy_publish_version(org, actor, course, ver, pg_temp.state(ver));
  perform pg_temp.ok(char_length(res ->> 'content_hash') = 64, 'published with a content hash');
  perform pg_temp.ok(exists (select 1 from public.academy_audit where object_id = ver and action = 'course.publish' and actor_user_id = actor), 'publication audited');
  perform pg_temp.fails(format(pub, org, actor, course, ver, pg_temp.state(ver)), 'no longer the current draft', 'second publication rejected');
  perform pg_temp.fails(format('update public.academy_lessons set title=''Changed'' where id=%L', l1), 'immutable', 'published content frozen');
  perform pg_temp.fails(format('delete from public.academy_course_versions where id=%L', ver), 'cannot be deleted', 'history cannot be deleted');

  -- Enrolment.
  perform pg_temp.fails(format('insert into public.academy_enrolments(organization_id,course_id,course_version_id,learner_id) values (%L,%L,%L,%L)', org, course, ver, learner), 'learning command', 'direct enrolment rejected');
  perform pg_temp.fails(format(en, org, actor, course, ver, people || jsonb_build_array(jsonb_build_object('driver_id', gen_random_uuid())), false), 'not available', 'unknown driver rejects the batch');
  perform pg_temp.ok(not exists (select 1 from public.academy_enrolments where course_id = course), 'batch is atomic');
  res := public.academy_enrol(org, actor, course, ver, people);
  perform pg_temp.ok(res #>> '{0,outcome}' = 'enrolled' and res #>> '{1,outcome}' = 'enrolled' and res #>> '{2,outcome}' = 'skipped', 'bulk enrolment skips duplicates');
  e1 := (res #>> '{0,enrolment_id}')::uuid; e2 := (res #>> '{1,enrolment_id}')::uuid;

  -- Progress.
  perform pg_temp.fails(format(pr, org, who, e2, l1, 'open', null, '[]'), 'not found', 'another learner is rejected');
  perform pg_temp.fails(format(pr, gen_random_uuid(), who, e1, l1, 'open', null, '[]'), 'not found', 'other organisation rejected');
  perform pg_temp.fails(format(pr, org, who, e1, l3, 'complete', null, '[]'), 'not available yet', 'exam cannot be completed as a lesson');
  perform pg_temp.fails(format('insert into public.academy_lesson_progress(organization_id,enrolment_id,lesson_id,course_version_id) values (%L,%L,%L,%L)', org, e1, l1, ver), 'learning command', 'direct progress rejected');
  perform public.academy_record_progress(org, drv_auth, e2, l1, 'open');
  perform public.academy_record_progress(org, who, e1, l1, 'open');
  perform public.academy_record_progress(org, who, e1, l1, 'complete');
  res := public.academy_record_progress(org, who, e1, l1, 'complete');
  perform pg_temp.ok((res ->> 'duplicate')::boolean, 'repeated completion is harmless');
  perform pg_temp.fails(format(pr, org, who, e1, l2, 'answer', 'zzz', '[]'), 'listed answers', 'unknown answer rejected');
  perform public.academy_record_progress(org, who, e1, l2, 'answer', 'a');
  res := public.academy_record_progress(org, who, e1, l2, 'answer', 'd');
  perform pg_temp.ok(not (res ->> 'correct')::boolean, 'wrong answer recorded as wrong');
  perform pg_temp.fails(format(pr, org, who, e1, l2, 'complete', null, '[]'), 'every question', 'completion needs every answer');
  perform public.academy_record_progress(org, who, e1, l2, 'answer', 'c');
  res := public.academy_record_progress(org, who, e1, l2, 'complete');
  perform pg_temp.ok((res ->> 'module_completed')::boolean and not (res ->> 'enrolment_completed')::boolean, 'module completes and the enrolment waits for the exam');

  -- New version.
  res := public.academy_create_version_draft(org, actor, course, ver);
  ver2 := (res ->> 'version_id')::uuid;
  set constraints all immediate;
  set constraints all deferred;
  perform pg_temp.ok((select array_agg(content order by content::text) from public.academy_lessons where course_version_id = ver)
    = (select array_agg(content order by content::text) from public.academy_lessons where course_version_id = ver2), 'new draft copies all content');
  perform pg_temp.fails(format(nd, org, actor, course, ver), 'already has a draft', 'one draft at a time');
  update public.academy_lessons set title = 'Edited' where course_version_id = ver2 and template = 'image';
  perform public.academy_publish_version(org, actor, course, ver2, pg_temp.state(ver2));
  perform pg_temp.ok((select status from public.academy_course_versions where id = ver) = 'superseded', 'previous version superseded');
  perform pg_temp.ok((select course_version_id from public.academy_enrolments where id = e1) = ver
    and (select count(*) from public.academy_lesson_progress where enrolment_id = e1 and status = 'completed') = 2, 'enrolment and progress stay on the first version');
  perform pg_temp.fails(format(pr, org, drv_auth, e2, (select id from public.academy_lessons where course_version_id = ver2 and template = 'image'), 'open', null, '[]'), 'not found', 'lessons of another version rejected');
  perform pg_temp.fails(format(en, org, actor, course, ver2, jsonb_build_array(jsonb_build_object('learner_id', learner)), true), 'finished or closed', 'no second open cycle');
  perform public.academy_withdraw_enrolment(org, actor, e2);
  perform pg_temp.fails(format(pr, org, drv_auth, e2, l1, 'complete', null, '[]'), 'closed', 'closed enrolment is frozen');
  res := public.academy_enrol(org, actor, course, ver2, jsonb_build_array(jsonb_build_object('driver_id', drv)), true);
  e3 := (res #>> '{0,enrolment_id}')::uuid;
  perform pg_temp.ok((select cycle_number = 2 and course_version_id = ver2 from public.academy_enrolments where id = e3), 'next cycle uses the current version');

  -- Archive.
  perform public.academy_archive_course(org, actor, course, ver2);
  perform pg_temp.fails(format(en, org, actor, course, ver2, people, false), 'current published version', 'archived course takes no enrolments');
  perform pg_temp.fails(format(nd, org, actor, course, ver2), 'Only a published course', 'archived course takes no draft');
  perform public.academy_record_progress(org, drv_auth, e3, (select id from public.academy_lessons where course_version_id = ver2 and template = 'image'), 'complete');

  -- Course without an exam.
  res := public.academy_create_draft_course(org, actor, 'test-006-create-2', 'ZZ-TEST-006B', 'Short course', '', null, 'Test', 'vl_chauffeur', 5, false, 'en-GB', '[{"title":"Only module"}]');
  course2 := (res ->> 'course_id')::uuid; ver3 := (res ->> 'version_id')::uuid; m3 := (res #>> '{module_ids,0}')::uuid;
  perform public.academy_save_draft(org, actor, ver3, jsonb_build_object('expected', pg_temp.state(ver3), 'lessons', jsonb_build_array(
    pg_temp.lesson(l5, m3, 1, 'interactive_checklist', '{"checklist":{"items":[{"id":"x","title":"X","required":true},{"id":"y","title":"Y","required":false}]}}'))));
  perform public.academy_publish_version(org, actor, course2, ver3, pg_temp.state(ver3));
  e4 := (public.academy_enrol(org, actor, course2, ver3, jsonb_build_array(jsonb_build_object('learner_id', learner))) #>> '{0,enrolment_id}')::uuid;
  perform pg_temp.fails(format(pr, org, who, e4, l5, 'complete', null, '["y"]'), 'checklist', 'required checklist items enforced');
  res := public.academy_record_progress(org, who, e4, l5, 'complete', null, '["x"]');
  perform pg_temp.ok((res ->> 'enrolment_completed')::boolean, 'course without exam completes');
  perform pg_temp.fails(format('delete from public.academy_enrolments where id=%L', e4), 'permission denied|cannot be deleted', 'enrolments cannot be deleted');

  reset role;
  perform pg_temp.ok(pg_temp.fingerprint() = before_fp, 'existing courses, lessons and media untouched');
end $$;

select 'All Academy step 2 tests passed' as result;
rollback;
