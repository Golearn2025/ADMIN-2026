# Academy foundation — rollback and recovery plan

**Status:** proposed only. Do not execute. Phase 2B is not authorised.

## Preconditions

1. Owner approval for a specific environment.
2. Confirm target project identity without printing secrets.
3. Run `001-academy-foundation-preflight.sql` read-only.
4. Abort if any `academy_*` object already exists, reused identity tables are missing, or the operator cannot confirm VL NEW.
5. Academy does not require Phase 6 rows in `schema_migrations`.

## Apply order, later and only after approval

One transaction:

1. `academy_media`
2. `academy_courses`
3. `academy_course_versions`
4. current version foreign keys on `academy_courses`
5. `academy_modules`
6. `academy_lessons`
7. `academy_learners`
8. `academy_enrolments`
9. `academy_lesson_progress`
10. `academy_audit`
11. immutability, identity, media, progress and audit triggers
12. RLS, revoke `anon`/`authenticated`, grant `service_role`

Then run `001-academy-foundation-validate.sql` read-only.

## Recovery before learning history exists

If post-migration validation fails and there are no enrolments, progress rows or retained audit events:

1. Stop Academy writes.
2. Run `001-academy-foundation-rollback.sql`.
3. Re-run preflight and confirm Academy objects are gone.
4. Existing production tables remain unchanged.

## Recovery after learning history exists

Do not drop tables.

1. Disable Academy writes in the server repository.
2. Keep published versions, media references, enrolments, progress and audit.
3. Repair with a forward fix, not a destructive rollback.
4. Annual recertification always inserts a new `cycle_number`. It never updates historical progress in place.

## What recovery must never do

- Alter `organizations`, `organization_members`, `drivers`, `chauffeur_*`, eligibility, pricing or bookings.
- Copy local fixture IDs into UUID columns.
- Rewrite a learner enrolment onto `drivers.id` after the learner becomes a chauffeur. Set `academy_learners.linked_driver_id` and keep historical `learner_id` rows.
