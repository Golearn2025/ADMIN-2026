# Academy atomic draft course — recovery plan

**Status:** proposed only. Do not execute. Do not apply to VL NEW.

## Preconditions

1. Foundation `20270101132426` / `academy_foundation_phase_2a_3` remains applied and is not re-run.
2. Owner approval names the target environment.
3. Run `003-academy-atomic-draft-course-preflight.sql` read-only.
4. Abort if the foundation is missing, the new RPC or idempotency table already exists, or the operator cannot confirm the approved target.

## Apply, later and only after approval

One transaction: `003-academy-atomic-draft-course.sql`.

The apply creates the idempotency table and `academy_create_draft_course`. It does not insert the Foundation course.

Then run `003-academy-atomic-draft-course-validate.sql` read-only.

Application wiring to call the RPC is a later step, after the approved apply. Until then the Admin repository must not depend on the missing function.

## Recovery if validation fails before any RPC course exists

1. Stop Academy writes.
2. Run the revoke in `003-academy-atomic-draft-course-recovery.sql`.
3. If the idempotency table is empty and no course was created, the commented drop block may remove only the incremental objects.
4. Foundation tables and existing production tables stay in place.

## Recovery after a draft course exists

Do not drop Academy tables or rewrite the draft.

1. Disable Academy writes in the server repository.
2. Keep the draft course, version, modules, lessons, audit and idempotency row.
3. Repair with a forward fix.

## What recovery must never do

- Re-apply or edit `20270101132426`.
- Drop foundation tables.
- Publish the draft, enrol drivers, or import demo fixture IDs.
- Alter `organizations`, `organization_members`, `drivers`, compliance, eligibility or pricing.
