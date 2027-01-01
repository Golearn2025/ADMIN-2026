# Learner-to-driver conversion lifecycle

Proposed only. Phase 2A is not approved. Phase 2B is not authorised.

`academy_learners` stays in the foundation. Conversion never deletes, overwrites, copies or merges historical education records.

## Before conversion

- The person exists as `academy_learners.id` inside one organisation.
- Enrolments and progress use `learner_id`.
- `linked_driver_id` is null.
- VL chauffeurs who never studied as external learners enrol only on `drivers.id`.

## During conversion

`academy_link_learner_to_driver(organization_id, learner_id, driver_id)` runs in one transaction:

1. Take advisory locks for the driver identity, then the learner identity.
2. Reject a missing learner, a different organisation, or a driver from another organisation.
3. If `linked_driver_id` already equals the same driver, return the row unchanged. The call is idempotent.
4. If the learner is already linked to a different driver, reject.
5. Lock the existing learner and driver enrolments and detect conflicts:
   - the same course and `cycle_number` on both identities
   - simultaneous invited or active paths on the same course
6. If a conflict exists, reject with an actionable error. Both records stay unchanged.
7. Set `linked_driver_id`. Do not update enrolments, progress, versions or media.
8. Append one audit event `learner.linked_to_driver`.

The unique index `(organization_id, linked_driver_id)` prevents two learners from claiming the same driver. Advisory locks stop conversion and enrolment writes from racing past cross-identity checks.

A direct `INSERT` or `UPDATE` of `academy_learners.linked_driver_id` is not a bypass. The learner trigger applies the same conflict checks, locks and audit write used by `academy_link_learner_to_driver()`. This includes `service_role`.

## After conversion

- Historical enrolments keep the original `learner_id`.
- Existing invited or active learner enrolments stay usable. The person continues and completes that same enrolment.
- Progress stays on the original enrolment. It is not reset or copied.
- Every new learner enrolment is rejected, regardless of the initial status. New enrolments use `drivers.id`.
- A new driver enrolment is rejected while the historical learner path for that course is still open.
- The same person cannot receive a second enrolment for the same course and `cycle_number`.
- Recertification inserts a new driver enrolment with a new `cycle_number` after the previous cycle is closed.

## What conversion never does

- Rewrite `learner_id` onto `drivers.id`
- Copy progress onto a second enrolment
- Delete or merge either enrolment
- Link identities across organisations
- Grant a second completion credit for the same course cycle
