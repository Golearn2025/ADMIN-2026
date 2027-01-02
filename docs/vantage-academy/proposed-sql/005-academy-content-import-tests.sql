-- Tests for 005-academy-content-import.sql. Run only with owner approval.
-- Requires the migration, one existing administrator and one Media Library photograph.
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

create function pg_temp.lesson(v uuid, op text) returns jsonb language sql as $$
  select to_jsonb(l) || jsonb_build_object('op', op) from public.academy_lessons l where id = v
$$;

create function pg_temp.fingerprint() returns text language sql as $$
  select md5(concat_ws('|',
    (select string_agg(to_jsonb(t)::text, ',' order by id) from public.academy_courses t where code <> 'ZZ-TEST-005'),
    (select string_agg(to_jsonb(t)::text, ',' order by t.id) from public.academy_course_versions t join public.academy_courses c on c.id = t.course_id where c.code <> 'ZZ-TEST-005'),
    (select string_agg(to_jsonb(t)::text, ',' order by t.id) from public.academy_modules t join public.academy_course_versions v on v.id = t.course_version_id join public.academy_courses c on c.id = v.course_id where c.code <> 'ZZ-TEST-005'),
    (select string_agg(to_jsonb(t)::text, ',' order by t.id) from public.academy_lessons t join public.academy_course_versions v on v.id = t.course_version_id join public.academy_courses c on c.id = v.course_id where c.code <> 'ZZ-TEST-005'),
    (select string_agg(to_jsonb(t)::text, ',' order by id) from public.academy_media t),
    (select string_agg(to_jsonb(t)::text, ',' order by media_id) from public.academy_media_library_state t),
    (select count(*) from public.academy_enrolments), (select count(*) from public.academy_lesson_progress)))
$$;


do $$
declare
  org uuid; actor uuid; media uuid; other_media uuid; org2 uuid; admin2 uuid; viewer uuid; t text; n int := 20;
  course uuid; ver uuid; ver2 uuid; m1 uuid; m2 uuid;
  l1 uuid := gen_random_uuid(); l2 uuid := gen_random_uuid(); l3 uuid := gen_random_uuid(); l4 uuid := gen_random_uuid();
  fp constant text := md5('request');
  q1 jsonb := '{"id":"Q1","text":"One?","options":[{"id":"a","label":"A"},{"id":"b","label":"B"}],"correctOptionId":"a","explanation":"E","critical":false,"practice":true,"status":"draft","version":1}';
  q2 jsonb;
  bank jsonb; changes jsonb; res jsonb; stale jsonb; before_fp text; tables_before int;
  save constant text := 'select public.academy_save_draft(%L,%L,%L,%L)';
  imp constant text := 'select public.academy_apply_import(%L,%L,%L,%L,%L,%L,%L)';
  pub constant text := 'update public.academy_course_versions set status=''published'', published_at=now(), content_hash=''h'' where id=%L';
begin
  -- Security.
  select count(*) into tables_before from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and relname like 'academy\_%';
  perform pg_temp.ok(tables_before = 13, 'still 13 Academy tables');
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
    on (om.organization_id = md.organization_id and om.role in ('root', 'owner', 'admin')) or om.role = 'root'
  limit 1;
  perform pg_temp.ok(org is not null, 'fixture administrator and photograph exist');
  select id into other_media from public.academy_media where organization_id = org and id <> media limit 1;
  before_fp := pg_temp.fingerprint();
  select om.organization_id, om.user_id into org2, admin2 from public.organization_members om
  where om.role in ('owner', 'admin') and om.organization_id <> org
    and not exists (select 1 from public.organization_members x where x.user_id = om.user_id and (x.role = 'root' or x.organization_id = org)) limit 1;
  select om.user_id into viewer from public.organization_members om
  where not exists (select 1 from public.organization_members x where x.user_id = om.user_id and x.role in ('root', 'owner', 'admin')) limit 1;

  set local role service_role;
  perform pg_temp.ok(public.academy_content_schema_version() = 1, 'schema version');

  res := public.academy_create_draft_course(org, actor, 'test-005-create', 'ZZ-TEST-005', 'Test course', '', null, 'Test', 'vl_chauffeur', 10, false, 'en-GB',
    '[{"title":"Module one"},{"title":"Module two"}]');
  course := (res ->> 'course_id')::uuid; ver := (res ->> 'version_id')::uuid;
  m1 := (res #>> '{module_ids,0}')::uuid; m2 := (res #>> '{module_ids,1}')::uuid;

  q2 := q1 || '{"id":"Q2","practice":false,"critical":true,"status":"approved","version":2}';
  bank := jsonb_build_object('config', '{"questionCount":1,"criticalCount":1}'::jsonb, 'questions', jsonb_build_array(q1, q2));
  changes := jsonb_build_object('expected', pg_temp.state(ver),
    'version', '{"estimated_duration_minutes":20}'::jsonb,
    'modules', '[]'::jsonb,
    'lessons', jsonb_build_array(
      jsonb_build_object('id', l1, 'op', 'add', 'module_id', m1, 'title', 'Image', 'template', 'image', 'minutes', 2, 'sort_order', 1,
        'content', '{"body":"x","meta":{"contentId":"T-1","temporaryPhoto":{"asset":"welcome"},"review":[{"id":"r1","status":"open"}]}}'::jsonb),
      jsonb_build_object('id', l2, 'op', 'add', 'module_id', m1, 'title', 'Check', 'template', 'knowledge_check', 'minutes', 2, 'sort_order', 2,
        'content', '{"practice":null,"questionRefs":["Q1"],"meta":{"contentId":"T-2"}}'::jsonb),
      jsonb_build_object('id', l3, 'op', 'add', 'module_id', m2, 'title', 'Exam', 'template', 'final_assessment', 'minutes', 10, 'sort_order', 1,
        'content', jsonb_build_object('assessment', bank, 'meta', '{"contentId":"T-3"}'::jsonb)),
      jsonb_build_object('id', l4, 'op', 'add', 'module_id', m2, 'title', 'Cert', 'template', 'certificate_presentation', 'minutes', 2, 'sort_order', 2,
        'content', '{"certificate":{"approved":false},"meta":{"contentId":"T-4"}}'::jsonb)),
    'audit', jsonb_build_array(jsonb_build_object('action', 'course.import', 'object_type', 'course_version', 'object_id', ver)));

  -- Authorisation and isolation.
  perform pg_temp.fails(format(imp, org, gen_random_uuid(), ver, 'test-005-key1', fp, changes, '[]'), 'not authorised', 'unknown actor rejected');
  perform pg_temp.fails(format(save, gen_random_uuid(), actor, ver, changes), 'not authorised|not found', 'other organisation rejected');
  perform pg_temp.fails(format(imp, org, actor, ver, 'x', fp, changes, '[]'), 'idempotency key', 'short key rejected');

  perform pg_temp.fails(format(save, org, gen_random_uuid(), ver, changes), 'not authorised', 'unknown actor cannot save');
  if viewer is not null then
    perform pg_temp.fails(format(imp, org, viewer, ver, 'test-005-key1', fp, changes, '[]'), 'not authorised', 'non-admin member rejected');
  end if;
  if admin2 is not null then
    perform pg_temp.fails(format(imp, org, admin2, ver, 'test-005-key1', fp, changes, '[]'), 'not authorised', 'admin of another organisation rejected');
    perform pg_temp.fails(format(save, org2, admin2, ver, changes), 'not found', 'foreign version hidden from another organisation');
    perform pg_temp.fails(format('select public.academy_publication_blockers(%L,%L)', org2, ver), 'not found', 'publication checks scoped by organisation');
    perform pg_temp.fails(format('insert into public.academy_lessons(organization_id,module_id,course_version_id,title,template,minutes,sort_order) values (%L,%L,%L,''X'',''text'',1,9)', org2, m1, ver), 'foreign key', 'cross-organisation lesson rejected');
  end if;

  -- Atomicity: the last lesson is invalid, so nothing is written.
  perform pg_temp.fails(format(imp, org, actor, ver, 'test-005-key1', fp, jsonb_set(changes, '{lessons,3,minutes}', '0'), '[]'), 'minutes_check', 'invalid lesson fails the import');
  perform pg_temp.ok((select count(*) from public.academy_lessons where course_version_id = ver) = 0
    and (select estimated_duration_minutes from public.academy_course_versions where id = ver) = 10
    and not exists (select 1 from public.academy_command_idempotency where idempotency_key = 'test-005-key1'), 'failed import leaves nothing');

  -- Import and idempotency.
  res := public.academy_apply_import(org, actor, ver, 'test-005-key1', fp, changes, '[{"o":1}]');
  perform pg_temp.ok((res ->> 'lessons')::int = 4 and (res ->> 'replayed')::boolean = false, 'import applied with native types and a temporary photo');
  res := public.academy_apply_import(org, actor, ver, 'test-005-key1', fp, '{}', '[]');
  perform pg_temp.ok((res ->> 'replayed')::boolean and res #>> '{outcome,0,o}' = '1', 'retry replays the first result');
  perform pg_temp.ok((select count(*) from public.academy_audit where object_id = ver and action = 'course.import') = 1, 'one audit event');
  perform pg_temp.fails(format(imp, org, actor, ver, 'test-005-key1', md5('other'), changes, '[]'), 'reused', 'key reuse with another request rejected');
  perform pg_temp.fails(format(imp, org, actor, ver, 'test-005-key2', fp, changes, '[]'), 'another window', 'stale import rejected');

  -- Audit integrity.
  perform pg_temp.ok((select actor_user_id = actor and metadata ->> 'actor' = actor::text from public.academy_audit where object_id = ver and action = 'course.import'), 'audit records the actor');
  perform pg_temp.fails(format('update public.academy_audit set action=''x'' where object_id=%L', ver), 'permission denied|append-only', 'audit cannot be changed');
  perform pg_temp.fails(format('delete from public.academy_audit where object_id=%L', ver), 'permission denied|append-only', 'audit cannot be deleted');
  perform pg_temp.fails('update public.academy_command_idempotency set result=''{}'' where idempotency_key=''test-005-key1''', 'permission denied|append-only', 'idempotency record is immutable');
  perform pg_temp.fails(format(save, org, actor, ver, jsonb_build_object('expected', pg_temp.state(ver), 'lessons', jsonb_build_array(pg_temp.lesson(l1, 'update') || '{"title":"Lost"}'), 'audit', '[{"action":null}]'::jsonb)), 'null value', 'failed audit aborts the save');
  perform pg_temp.ok((select title from public.academy_lessons where id = l1) = 'Image', 'aborted save rolled back');

  -- Native types.
  begin
    foreach t in array array['text','do_dont','interactive_scenario','conversation_simulation','interactive_checklist','process_timeline','rules_policy'] loop
      n := n + 1;
      insert into public.academy_lessons(organization_id,module_id,course_version_id,title,template,minutes,sort_order) values (org,m1,ver,'Type',t,1,n);
    end loop;
    if (select count(distinct template) from public.academy_lessons where course_version_id = ver) <> 11 then raise exception 'FAIL: native types'; end if;
    raise exception 'undo' using errcode = 'ZZ001';
  exception when sqlstate 'ZZ001' then null;
  end;
  perform pg_temp.ok(true, 'all 11 native types stored');
  perform pg_temp.ok((select count(*) from public.academy_lessons where course_version_id = ver) = 4, 'subtransaction rollback discards writes');
  perform pg_temp.fails(format('update public.academy_lessons set template=''video'' where id=%L', l1), 'template_check', 'unknown type rejected');

  -- Identity.
  perform pg_temp.fails(format('insert into public.academy_lessons(organization_id,module_id,course_version_id,title,template,minutes,sort_order,content) values (%L,%L,%L,''Dup'',''text'',1,9,''{"meta":{"contentId":"T-1"}}'')', org, m1, ver), 'content_id_uidx', 'duplicate content ID rejected');
  perform pg_temp.fails(format('insert into public.academy_lessons(organization_id,module_id,course_version_id,title,template,minutes,sort_order,content) values (%L,%L,%L,''Dup'',''certificate_presentation'',1,9,''{"certificate":{}}'')', org, m1, ver), 'programme_uidx', 'second certificate rejected');
  perform pg_temp.fails(format('insert into public.academy_lessons(organization_id,module_id,course_version_id,title,template,minutes,sort_order) values (%L,%L,%L,''Img'',''image'',1,9)', org, m1, ver), 'image_media_check', 'image lesson without any photo rejected');
  perform pg_temp.fails(format('update public.academy_lessons set content = content || ''{"storedTemplate":"image"}'' where id=%L', l1), 'content_check', 'legacy encoding rejected');
  perform pg_temp.fails(format('update public.academy_lessons set media_id=%L where id=%L', gen_random_uuid(), l1), 'foreign key', 'unknown or foreign media rejected');

  -- Protection of existing edits.
  perform pg_temp.fails(format(imp, org, actor, ver, 'test-005-key3', fp, jsonb_build_object('expected', pg_temp.state(ver), 'lessons', jsonb_build_array(pg_temp.lesson(l1, 'delete'))), '[]'), 'Unsupported', 'import cannot delete');
  perform pg_temp.fails(format(imp, org, actor, ver, 'test-005-key3', fp, jsonb_build_object('expected', pg_temp.state(ver), 'lessons', jsonb_build_array(pg_temp.lesson(l1, 'sync') || '{"title":"Changed"}')), '[]'), 'without replacement', 'import cannot silently edit text');
  perform pg_temp.fails(format(imp, org, actor, ver, 'test-005-key3', fp, jsonb_build_object('expected', pg_temp.state(ver), 'lessons', jsonb_build_array(jsonb_set(pg_temp.lesson(l3, 'replace'), '{content,assessment,questions}', jsonb_build_array(q1)))), '[]'), 'discard saved questions', 'import cannot reset the bank');

  perform pg_temp.fails(format(imp, org, actor, ver, 'test-005-key3', fp, jsonb_build_object('expected', pg_temp.state(ver), 'lessons', jsonb_build_array(jsonb_set(pg_temp.lesson(l3, 'replace'), '{content,assessment,questions,1,text}', '"Overwritten?"'))), '[]'), 'discard saved questions', 'import cannot overwrite an approved question');
  perform pg_temp.fails(format(imp, org, actor, ver, 'test-005-key3', fp, jsonb_build_object('expected', pg_temp.state(ver), 'lessons', jsonb_build_array(pg_temp.lesson(l1, 'replace') || '{"sort_order":7}')), '[]'), 'cannot move', 'import cannot reorder lessons');

  -- Question bank integrity.
  perform pg_temp.fails(format('update public.academy_lessons set content = content - ''questionRefs'' || ''{"practice":{"id":"Q1"}}'' where id=%L', l2), 'stored in the question bank', 'second copy of a question rejected');
  perform pg_temp.fails(format('update public.academy_lessons set content = jsonb_set(content, ''{questionRefs}'', ''["Q2"]'') where id=%L', l2), 'not a practice question', 'exam question cannot leak into practice');
  perform pg_temp.fails(format('delete from public.academy_lessons where id=%L', l3), 'missing question bank', 'bank in use cannot be deleted');

  -- Concurrency.
  stale := pg_temp.state(ver);
  perform public.academy_save_draft(org, actor, ver, jsonb_build_object('expected', stale, 'lessons', jsonb_build_array(pg_temp.lesson(l1, 'update') || jsonb_build_object('media_id', media))));
  perform pg_temp.fails(format(save, org, actor, ver, jsonb_build_object('expected', stale, 'lessons', jsonb_build_array(pg_temp.lesson(l1, 'update') || '{"title":"Late"}'))), 'another window', 'stale Studio save rejected');
  perform pg_temp.fails(format(save, org, actor, ver, jsonb_build_object('expected', '{"modules":[],"lessons":[]}'::jsonb, 'lessons', jsonb_build_array(pg_temp.lesson(l1, 'update')))), 'expected state', 'unguarded save rejected');
  perform pg_temp.fails(format(imp, org, actor, ver, 'test-005-key4', fp, jsonb_build_object('expected', pg_temp.state(ver), 'lessons', jsonb_build_array(pg_temp.lesson(l1, 'replace') || jsonb_build_object('media_id', other_media))), '[]'), 'saved photograph', 'import keeps saved photographs');
  perform public.academy_save_draft(org, actor, ver, jsonb_build_object('expected', pg_temp.state(ver), 'lessons',
    jsonb_build_array(pg_temp.lesson(l1, 'update') || '{"sort_order":2}', pg_temp.lesson(l2, 'update') || '{"sort_order":1}')));
  perform pg_temp.ok((select sort_order from public.academy_lessons where id = l1) = 2, 'reordering is atomic');

  perform pg_temp.fails(format(save, org, actor, ver, jsonb_build_object('expected', pg_temp.state(ver), 'lessons', jsonb_build_array(pg_temp.lesson(l1, 'update') || '{"sort_order":1}'))), 'duplicate key', 'clashing order rejected');
  perform public.academy_save_draft(org, actor, ver, jsonb_build_object('expected', pg_temp.state(ver), 'version',
    (select to_jsonb(v) || '{"title":"Renamed course"}' from public.academy_course_versions v where id = ver)));
  perform pg_temp.ok((select title from public.academy_course_versions where id = ver) = 'Renamed course', 'course settings saved');
  perform pg_temp.fails(format(save, org, actor, ver, jsonb_build_object('expected', stale || '{"modules":[],"lessons":[],"exact":false}'::jsonb)), 'another window', 'stale course settings rejected');

  -- Publication.
  perform pg_temp.ok(cardinality(public.academy_publication_blockers(org, ver)) = 2, 'review and certificate blockers reported');
  update public.academy_lessons set media_id = null where id = l1;
  perform pg_temp.fails(format(pub, ver), 'permanent photograph', 'temporary photo blocks publication');
  update public.academy_lessons set media_id = media, content = jsonb_set(content, '{meta,review,0,status}', '"confirmed"') where id = l1;
  perform pg_temp.fails(format(pub, ver), 'certificate settings', 'unapproved certificate blocks publication');
  update public.academy_lessons set content = jsonb_set(content, '{certificate,approved}', 'true') where id = l4;
  update public.academy_lessons set content = jsonb_set(content, '{assessment,questions,1,status}', '"draft"') where id = l3;
  perform pg_temp.fails(format(pub, ver), 'approved exam questions', 'unapproved questions block publication');
  update public.academy_lessons set content = jsonb_set(content, '{assessment,questions,1,status}', '"approved"') where id = l3;
  perform pg_temp.fails(format('insert into public.academy_course_versions(organization_id,course_id,version_number,status,title,category,audience,estimated_duration_minutes,content_hash,published_at) values (%L,%L,9,''published'',''T'',''C'',''vl_chauffeur'',1,''h'',now())', org, course), 'created as drafts', 'direct insert of a published version rejected');
  set constraints all immediate;
  set constraints all deferred;
  execute format(pub, ver);

  -- Published bank stays with its version.
  insert into public.academy_course_versions(organization_id, course_id, version_number, title, category, audience, estimated_duration_minutes)
  values (org, course, 2, 'Next', 'Test', 'vl_chauffeur', 10) returning id into ver2;
  insert into public.academy_modules(organization_id, course_version_id, title, sort_order) values (org, ver2, 'Next module', 1) returning id into m2;
  insert into public.academy_lessons(organization_id, module_id, course_version_id, title, template, minutes, sort_order, content)
  select org, m2, ver2, title, template, minutes, sort_order, jsonb_set(content, '{assessment,questions,0,text}', '"Changed?"') from public.academy_lessons where id = l3;
  perform pg_temp.ok((select content #>> '{assessment,questions,0,text}' from public.academy_lessons where id = l3) = 'One?', 'same content ID allowed in a new version; published bank unchanged');
  perform pg_temp.fails(format('update public.academy_lessons set title=''x'' where id=%L', l3), 'immutable', 'published exam is frozen');
  perform pg_temp.fails(format('update public.academy_lessons set course_version_id=%L, module_id=%L where id=%L', ver2, m2, l2), 'immutable|another course version', 'published lesson cannot move');
  perform pg_temp.fails(format(save, org, actor, ver, jsonb_build_object('expected', pg_temp.state(ver))), 'Only draft', 'published version rejects saves');

  reset role;
  perform pg_temp.ok(pg_temp.fingerprint() = before_fp, 'existing courses, lessons, media and progress untouched');
end $$;

select 'All Academy step 1 tests passed' as result;
rollback;
