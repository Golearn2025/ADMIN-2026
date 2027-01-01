-- PROPOSED ONLY. Read-only preflight. Do not apply Storage or schema changes.
-- Target after later approval: VL NEW (ruskhucrvjvuuzwlboqn)

select column_name, data_type, is_nullable
from information_schema.columns
where table_schema = 'public' and table_name = 'academy_media'
order by ordinal_position;

select id, name, public
from storage.buckets
where id in (
  'academy-media',
  'driver-documents',
  'vehicle-documents',
  'driver-profile-photos',
  'comms-media'
)
order by id;

select count(*) as academy_media_rows from public.academy_media;
select count(*) as foundation_lessons
from public.academy_lessons l
join public.academy_course_versions v on v.id = l.course_version_id
join public.academy_courses c on c.id = v.course_id
where c.code = 'VL-CF-001';
select cover_media_id
from public.academy_course_versions v
join public.academy_courses c on c.id = v.course_id
where c.code = 'VL-CF-001';

-- Expected: 0 rows. Existing image lessons without media would fail the new check.
select count(*) as image_lessons_without_media
from public.academy_lessons where template = 'image' and media_id is null;

-- Expected: 0 rows.
select policyname from pg_policies
where schemaname = 'storage' and policyname like 'academy_media%';

-- Expected: both true.
select relname, relrowsecurity from pg_class
where oid in ('storage.objects'::regclass, 'storage.buckets'::regclass);
