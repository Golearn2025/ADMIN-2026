# Learner-to-driver conversion lifecycle

Proposed only. Phase 2B is not authorised.

`academy_learners` stays in the foundation. Conversion never deletes, overwrites or merges historical education records.

## Before conversion

- The person exists as `academy_learners.id` inside one organisation.
- Enrolments and progress use `learner_id`.
- `linked_driver_id` is null.
- VL chauffeurs who never studied as external learners enrol only on `drivers.id`.

## During conversion

`academy_link_learner_to_driver(organization_id, learner_id, driver_id)` runs in one statement:

1. Lock the learner row.
2. Reject a missing learner, a different organisation, or a driver from another organisation.
3. If `linked_driver_id` already equals the same driver, return the row unchanged. The call is idempotent.
4. If the learner is already linked to a different driver, reject.
5. Set `linked_driver_id`. Do not update enrolments, progress, versions or media.
6. Append one audit event `learner.linked_to_driver`.

The unique index `(organization_id, linked_driver_id)` prevents two learners from claiming the same driver.

## After conversion

- Historical enrolments keep the original `learner_id`.
- Completed progress stays on those enrolments.
- New invited or active enrolments for that person must use `drivers.id`.
- A new learner enrolment for a converted learner is rejected.
- The same person cannot receive a second enrolment for the same course and `cycle_number` through the linked driver identity.
- Recertification inserts a new driver enrolment with a new `cycle_number`. It does not rewrite learner history.

## Conflicting active paths

If the learner still has an invited or active enrolment, conversion is still allowed because identity linking must not rewrite history.

A new active driver enrolment for that same course is rejected while the learner path remains open. This prevents duplicate learning paths and duplicate concurrent progress.

How that open learner enrolment should later be closed, continued or replaced is an owner decision. Phase 2A.1 does not withdraw, complete or merge it automatically.

Available options, not implemented:

1. Keep the learner enrolment until it completes or is withdrawn, then allow the driver path.
2. After an approved administrative rule, withdraw the learner enrolment and start a driver enrolment, keeping the withdrawn row.
3. Keep the learner enrolment as the only path for that cycle and delay driver enrolment until the next cycle.

## What conversion never does

- Rewrite `learner_id` onto `drivers.id`
- Copy progress onto a second enrolment
- Delete the learner row
- Link identities across organisations
- Grant a second completion credit for the same course cycle
