-- SYNTHETIC LOCAL SEED ONLY. Disposable Academy Phase 2B database.
-- No production identities, no PII, no VL NEW.

insert into public.organizations (id) values
  ('11111111-1111-4111-8111-111111111111'),
  ('22222222-2222-4222-8222-222222222222')
on conflict (id) do nothing;

insert into public.organization_members (organization_id, user_id, role) values
  ('11111111-1111-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01', 'admin'),
  ('11111111-1111-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa03', 'member'),
  ('22222222-2222-4222-8222-222222222222', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa02', 'admin')
on conflict do nothing;

insert into public.drivers (id, organization_id, first_name, last_name, name) values
  ('33333333-3333-4333-8333-333333333331', '11111111-1111-4111-8111-111111111111', 'Ada', 'Cole', 'Ada Cole'),
  ('33333333-3333-4333-8333-333333333332', '11111111-1111-4111-8111-111111111111', 'Ben', 'Hart', 'Ben Hart'),
  ('33333333-3333-4333-8333-333333333333', '11111111-1111-4111-8111-111111111111', 'Cara', 'Ng', 'Cara Ng'),
  ('44444444-4444-4444-8444-444444444441', '22222222-2222-4222-8222-222222222222', 'Other', 'Org', 'Other Org')
on conflict (id) do nothing;

insert into public.academy_media (id, organization_id, storage_key, kind, alt) values
  ('88888888-8888-4888-8888-888888888801', '11111111-1111-4111-8111-111111111111', 'academy/local/welcome.jpg', 'image', 'Welcome'),
  ('88888888-8888-4888-8888-888888888802', '22222222-2222-4222-8222-222222222222', 'academy/local/other.jpg', 'image', 'Other org')
on conflict (id) do nothing;

insert into public.academy_courses (id, organization_id, code, status) values
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb01', '11111111-1111-4111-8111-111111111111', 'VL-FOUNDATION', 'draft'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb02', '22222222-2222-4222-8222-222222222222', 'VL-OTHER', 'draft')
on conflict (id) do nothing;

insert into public.academy_course_versions (
  id, organization_id, course_id, version_number, status, title, description, cover_media_id,
  category, audience, estimated_duration_minutes, required, language
) values
  (
    'cccccccc-cccc-4ccc-8ccc-cccccccccc01',
    '11111111-1111-4111-8111-111111111111',
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb01',
    1, 'draft', 'Vantage Lane Chauffeur Foundation', 'Synthetic local course',
    '88888888-8888-4888-8888-888888888801', 'Foundation', 'vl_chauffeur', 20, true, 'en-GB'
  ),
  (
    'cccccccc-cccc-4ccc-8ccc-cccccccccc02',
    '22222222-2222-4222-8222-222222222222',
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb02',
    1, 'draft', 'Other organisation course', 'Cross-org synthetic course',
    '88888888-8888-4888-8888-888888888802', 'Foundation', 'vl_chauffeur', 10, false, 'en-GB'
  )
on conflict (id) do nothing;

update public.academy_courses
set current_draft_version_id = 'cccccccc-cccc-4ccc-8ccc-cccccccccc01'
where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb01';

update public.academy_courses
set current_draft_version_id = 'cccccccc-cccc-4ccc-8ccc-cccccccccc02'
where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb02';

insert into public.academy_modules (id, organization_id, course_version_id, title, summary, sort_order) values
  ('dddddddd-dddd-4ddd-8ddd-dddddddddd01', '11111111-1111-4111-8111-111111111111', 'cccccccc-cccc-4ccc-8ccc-cccccccccc01', 'Arrival', 'Pickup standards', 1),
  ('dddddddd-dddd-4ddd-8ddd-dddddddddd02', '22222222-2222-4222-8222-222222222222', 'cccccccc-cccc-4ccc-8ccc-cccccccccc02', 'Other', 'Other', 1)
on conflict (id) do nothing;

insert into public.academy_lessons (
  id, organization_id, module_id, course_version_id, title, template, minutes, icon, media_id, sort_order, content
) values
  (
    'eeeeeeee-eeee-4eee-8eee-eeeeeeeeee01',
    '11111111-1111-4111-8111-111111111111',
    'dddddddd-dddd-4ddd-8ddd-dddddddddd01',
    'cccccccc-cccc-4ccc-8ccc-cccccccccc01',
    'Greeting', 'text', 2, 'shield', '88888888-8888-4888-8888-888888888801', 1,
    '{"statement":"Greet the passenger.","body":null,"instructions":[],"comparison":null,"practice":null,"conversation":null,"checklist":null,"timeline":null,"policy":null}'::jsonb
  ),
  (
    'eeeeeeee-eeee-4eee-8eee-eeeeeeeeee02',
    '22222222-2222-4222-8222-222222222222',
    'dddddddd-dddd-4ddd-8ddd-dddddddddd02',
    'cccccccc-cccc-4ccc-8ccc-cccccccccc02',
    'Other lesson', 'text', 2, 'shield', null, 1,
    '{"statement":"Other.","body":null,"instructions":[],"comparison":null,"practice":null,"conversation":null,"checklist":null,"timeline":null,"policy":null}'::jsonb
  )
on conflict (id) do nothing;

insert into public.academy_learners (id, organization_id, display_name, status) values
  ('ffffffff-ffff-4fff-8fff-fffffffffff1', '11111111-1111-4111-8111-111111111111', 'External Learner One', 'active'),
  ('ffffffff-ffff-4fff-8fff-fffffffffff2', '11111111-1111-4111-8111-111111111111', 'Simulation Learner', 'active'),
  ('ffffffff-ffff-4fff-8fff-fffffffffff3', '22222222-2222-4222-8222-222222222222', 'Other Org Learner', 'active')
on conflict (id) do nothing;
