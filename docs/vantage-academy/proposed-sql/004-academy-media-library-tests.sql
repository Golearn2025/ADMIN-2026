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
create function pg_temp.expect_true(p boolean, l text) returns void language plpgsql as $$
begin if p is not true then raise exception 'FAIL %', l; end if; raise info 'PASS check: %', l; end $$;
set role service_role;
select pg_temp.expect_true(((select count(*) from academy_media_categories where organization_id='11111111-1111-4111-8111-111111111111')=11), 'seeded');
select pg_temp.expect_ok($q$select academy_seed_media_categories('11111111-1111-4111-8111-111111111111'); select academy_seed_media_categories('22222222-2222-4222-8222-222222222222')$q$, 'seed idempotent');
select pg_temp.expect_true(((select count(*) from academy_media_categories)=22), '22 categories');
select pg_temp.expect_ok($q$insert into academy_media_categories(organization_id,name) values ('11111111-1111-4111-8111-111111111111','Trains')$q$, 'create category');
select pg_temp.expect_fail($q$insert into academy_media_categories(organization_id,name) values ('11111111-1111-4111-8111-111111111111','trains')$q$, 'duplicate category');
select pg_temp.expect_ok($q$update academy_media_categories set name='Rail' where name='Trains'$q$, 'rename category');
select pg_temp.expect_ok($q$update academy_media_categories set archived_at=now() where name='Rail'$q$, 'archive category');
select pg_temp.expect_fail($q$update academy_media_categories set archived_at=now() where is_default$q$, 'archive default');
select pg_temp.expect_ok($q$insert into academy_media_uploads(id,organization_id,idempotency_key,alt,category_id,original_name,mime_type,byte_size,width,height,sha256,replaces_media_id) select 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1','11111111-1111-4111-8111-111111111111',gen_random_uuid(),'Car',id,'a.jpg','image/jpeg',100,800,600,repeat('a',64),null from academy_media_categories where organization_id='11111111-1111-4111-8111-111111111111' and name='Fleet'$q$, 'journal');
select pg_temp.expect_fail($q$select academy_finalize_media_upload('11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1')$q$, 'finalise without files');
select pg_temp.expect_fail($q$insert into storage.objects(bucket_id,name,version) values ('academy-media','11111111-1111-4111-8111-111111111111/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1/other.jpg','v1')$q$, 'unexpected file');
select pg_temp.expect_fail($q$insert into storage.objects(bucket_id,name) values ('academy-media','11111111-1111-4111-8111-111111111111/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3/thumb.jpg')$q$, 'file without journal');
select pg_temp.expect_ok($q$insert into storage.objects(bucket_id,name,version) values ('academy-media','11111111-1111-4111-8111-111111111111/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1/original.jpg','v1'); insert into storage.objects(bucket_id,name,version) values ('academy-media','11111111-1111-4111-8111-111111111111/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1/display.jpg','v1'); insert into storage.objects(bucket_id,name,version) values ('academy-media','11111111-1111-4111-8111-111111111111/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1/thumb.jpg','v1')$q$, 'files');
select pg_temp.expect_fail($q$select academy_finalize_media_upload('22222222-2222-4222-8222-222222222222','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1')$q$, 'other org finalise');
select pg_temp.expect_fail($q$delete from storage.objects where name='11111111-1111-4111-8111-111111111111/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1/thumb.jpg'$q$, 'delete pending');
select pg_temp.expect_ok($q$select academy_finalize_media_upload('11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1'); select academy_finalize_media_upload('11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1')$q$, 'finalise twice');
select pg_temp.expect_true(((select count(*) from academy_audit where object_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1')=1), 'one audit');
select pg_temp.expect_fail($q$update storage.objects set version='v2' where name='11111111-1111-4111-8111-111111111111/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1/original.jpg'$q$, 'overwrite');
select pg_temp.expect_fail($q$update storage.objects set name='x' where name='11111111-1111-4111-8111-111111111111/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1/original.jpg'$q$, 'move');
select pg_temp.expect_fail($q$delete from storage.objects where name='11111111-1111-4111-8111-111111111111/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1/original.jpg'$q$, 'delete file');
select pg_temp.expect_fail($q$update academy_media_uploads set status='abandoned' where id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1'$q$, 'abandon completed');
select pg_temp.expect_fail($q$update academy_media set sha256=repeat('b',64)$q$, 'change hash');
select pg_temp.expect_fail($q$delete from academy_media$q$, 'delete row');
select pg_temp.expect_ok($q$update academy_media set alt='Black car', focal_x=20$q$, 'edit draft media');
select pg_temp.expect_fail($q$update academy_media_library_state set category_id=(select id from academy_media_categories where name='Rail')$q$, 'assign archived');
select pg_temp.expect_fail($q$update academy_media_library_state set category_id=(select id from academy_media_categories where organization_id='22222222-2222-4222-8222-222222222222' and is_default)$q$, 'cross org category');
select pg_temp.expect_ok($q$insert into storage.objects(bucket_id,name,version) values ('other','x','1'); update storage.objects set version='2' where bucket_id='other'; delete from storage.objects where bucket_id='other'$q$, 'other buckets unaffected');
select pg_temp.expect_ok($q$insert into academy_media_uploads(id,organization_id,idempotency_key,alt,category_id,original_name,mime_type,byte_size,width,height,sha256,replaces_media_id) select 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2','11111111-1111-4111-8111-111111111111',gen_random_uuid(),'Car',id,'a.jpg','image/jpeg',100,800,600,repeat('a',64),null from academy_media_categories where organization_id='11111111-1111-4111-8111-111111111111' and name='Fleet'; insert into storage.objects(bucket_id,name,version) values ('academy-media','11111111-1111-4111-8111-111111111111/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2/original.jpg','v1'); update academy_media_uploads set status='abandoned' where id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2'; delete from storage.objects where name like '11111111-1111-4111-8111-111111111111/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2/%'; update academy_media_uploads set cleaned_at=now() where id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2'$q$, 'abandon and clean');
select pg_temp.expect_fail($q$select academy_finalize_media_upload('11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2')$q$, 'finalise abandoned');
select pg_temp.expect_fail($q$insert into academy_lessons(organization_id,module_id,course_version_id,title,template,minutes,sort_order) values ('11111111-1111-4111-8111-111111111111','dddddddd-dddd-4ddd-8ddd-ddddddddddd1','cccccccc-cccc-4ccc-8ccc-ccccccccccc1','L','image',2,1)$q$, 'image without media');
select pg_temp.expect_ok($q$insert into academy_lessons(id,organization_id,module_id,course_version_id,title,template,minutes,sort_order,media_id,media_focal_x,media_focal_y) values ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1','11111111-1111-4111-8111-111111111111','dddddddd-dddd-4ddd-8ddd-ddddddddddd1','cccccccc-cccc-4ccc-8ccc-ccccccccccc1','L','image',2,1,'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',10,20); update academy_course_versions set cover_media_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',cover_focal_x=5,cover_focal_y=6 where id='cccccccc-cccc-4ccc-8ccc-ccccccccccc1'$q$, 'per-use framing');
select pg_temp.expect_fail($q$update academy_lessons set media_focal_y=null$q$, 'half framing');
select pg_temp.expect_ok($q$update academy_course_versions set status='published',published_at=now(),content_hash='h' where id='cccccccc-cccc-4ccc-8ccc-ccccccccccc1'$q$, 'publish');
select pg_temp.expect_fail($q$update academy_media set alt='x'$q$, 'frozen media');
select pg_temp.expect_fail($q$update academy_course_versions set status='superseded',cover_focal_x=50 where id='cccccccc-cccc-4ccc-8ccc-ccccccccccc1'$q$, 'frozen cover framing');
select pg_temp.expect_ok($q$update academy_media_library_state set category_id=(select id from academy_media_categories where organization_id='11111111-1111-4111-8111-111111111111' and is_default)$q$, 'recategorise frozen');
select pg_temp.expect_ok($q$insert into academy_media_uploads(id,organization_id,idempotency_key,alt,category_id,original_name,mime_type,byte_size,width,height,sha256,replaces_media_id) select 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3','11111111-1111-4111-8111-111111111111',gen_random_uuid(),'Car',id,'a.jpg','image/jpeg',100,800,600,repeat('a',64),'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1' from academy_media_categories where organization_id='11111111-1111-4111-8111-111111111111' and name='Fleet'; insert into storage.objects(bucket_id,name,version) values ('academy-media','11111111-1111-4111-8111-111111111111/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3/original.jpg','v1'); insert into storage.objects(bucket_id,name,version) values ('academy-media','11111111-1111-4111-8111-111111111111/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3/display.jpg','v1'); insert into storage.objects(bucket_id,name,version) values ('academy-media','11111111-1111-4111-8111-111111111111/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3/thumb.jpg','v1'); select academy_finalize_media_upload('11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3')$q$, 'replace');
select pg_temp.expect_true(((select archived_at is not null from academy_media_library_state where media_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1') and (select media_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1' from academy_lessons where id='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1')), 'history preserved');
select pg_temp.expect_ok($q$update academy_course_versions set status='superseded' where id='cccccccc-cccc-4ccc-8ccc-ccccccccccc1'$q$, 'supersede');
reset role; set role authenticated;
select pg_temp.expect_fail($q$select * from academy_media_categories$q$, 'client read');
select pg_temp.expect_true(((select count(*) from storage.objects)=0), 'client sees no objects');
