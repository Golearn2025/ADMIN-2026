# Academy media storage: provisioning procedure

Status: **applied and provisioned** on 1 January 2027 with owner approval. Do not run steps 3 and 5 again.

- Migration: `20270101200650` `academy_media_library`, applied verbatim from commit `e0decc4105ded4b8deda85e533de2390770dd152`.
- Bucket `academy-media` created through the Storage API. Preflight and post-checks passed.
- `ACADEMY_MEDIA_STORAGE=1` enabled on the local Academy v1.22 server.
- The first upload (step 8) is left to the owner. No test photograph was uploaded.

The sections below are kept as reviewed.

Target: Supabase project VL NEW (`ruskhucrvjvuuzwlboqn`).

## Required approval

> I approve applying `004-academy-media-library.sql` (revision 3, at the reviewed commit) to VL NEW `ruskhucrvjvuuzwlboqn`, creating the private `academy-media` bucket through the Storage API, enabling `ACADEMY_MEDIA_STORAGE=1` on the local Academy v1.22 server, and uploading one permanent test photograph.

This approval does not cover a merge, a deployment or opening Academy in production builds.

## Bucket

| Setting | Value |
| --- | --- |
| ID and name | `academy-media` |
| Access | Private |
| File size limit | 10,000,000 bytes |
| MIME types | `image/jpeg`, `image/png`, `image/webp`, `image/heic` |
| Versioning | Off |

Objects live at `{organization_id}/{media_id}/` as `original.{ext}`, `display.jpg` and `thumb.jpg`.

## Steps

1. Check out the approved commit of `2026-12-31-v1.22`.
2. Run `004-academy-media-library-preflight.sql` (read-only). Stop if `academy_media` has rows, the bucket or new tables exist, or any expected value differs.
3. Apply `004-academy-media-library.sql` as one migration. It is a single transaction and writes no rows to `storage`.
4. Dry run: `npx tsx --env-file=.env.local scripts/academy-media-provision.ts`. Expect `would-create`.
5. Create the bucket: `npx tsx --env-file=.env.local scripts/academy-media-provision.ts --apply --confirm=ruskhucrvjvuuzwlboqn`. The script calls `supabase.storage.createBucket`, reads the bucket back and checks it. It never changes an existing bucket. Expect `created`.
6. Run `004-academy-media-library-validate.sql` (read-only) and confirm every expected result.
7. Set `ACADEMY_MEDIA_STORAGE=1` in `.env.local` and restart the local Academy server.
8. Smoke test in Media Library. Upload one photograph the organisation is happy to keep, because completed uploads cannot be deleted. Confirm that it displays, can be filed in a category, and that its original downloads. Confirm the Foundation draft is unchanged.

## How it works

- The hosted library turns on only when `ACADEMY_MEDIA_STORAGE=1`, the migration is present and the bucket matches the settings above.
- Only authenticated Academy Admin API routes reach the bucket. A restrictive policy blocks `anon` and `authenticated`.
- Each upload is journalled in `academy_media_uploads` with an idempotency key. Files are written with `upsert: false`. `academy_finalize_media_upload` then checks that all three files exist and creates the media row atomically.
- The server and the browser each retry transient failures up to three attempts. Uploads idle for 10 minutes are recovered when the library is opened, or through `POST /api/admin/academy/media/recover`. Uploads without an intact original are abandoned. Failing uploads are abandoned after 24 hours.
- Triggers on `storage.objects` accept files only for pending uploads, reject overwrites and moves, and allow deletion only for abandoned uploads.
- Replacing a photograph creates a new item and archives the old one. Lessons keep the item they use. Details of media used in published content are fixed.
- Signed URLs last 5 minutes and are renewed about a minute early, when the tab becomes visible again, and after a load error. Draft state holds only a stable address.

## Rollback

- Before any upload: unset `ACADEMY_MEDIA_STORAGE`, delete the empty bucket through the Storage API or dashboard, then run `004-academy-media-library-rollback.sql`.
- After any upload: unset `ACADEMY_MEDIA_STORAGE` and restart. Stored photographs are kept but stay hidden in the app until the flag is back on. The rollback script refuses to run.

## Not yet verified live

The SQL was tested on a local PostgreSQL 15 cluster with a stub `storage` schema, and the server code against in-memory fakes. Real bucket creation, the interaction of the triggers with the Supabase Storage service, PostgREST calls and real signed URLs are first exercised in steps 5 to 8. If the smoke upload fails, unset the flag and investigate.
