# Foundation programme

## Where things live

| Area | Location |
|---|---|
| Authored lessons and questions | `lib/academy/content/foundation/modules/*.json` |
| Package assembly | `lib/academy/content/foundation/index.ts` (server only, contains answer keys) |
| Import, exam, certificate and review logic | `lib/academy/programme/` |
| Persistence and admin simulation | `lib/academy/services/programme.ts` |
| API | `app/api/admin/academy/courses/[courseId]/programme/` |
| UI | `components/academy/programme/`, `/academy/courses/[courseId]/programme/[section]` |
| Proposed schema | `docs/vantage-academy/proposed-sql/005-academy-content-import*.sql` (not applied) |

## Storage (migration 005, proposed)

All eleven templates are stored natively in `academy_lessons.template`. Extensions live in `content`: `meta` (stable content ID, temporary photo, review points), `objective` and per-answer `feedback`.

- An image lesson in a draft may have only `meta.temporaryPhoto`. `academy_publication_blockers` and a trigger on `academy_course_versions` require a permanent `media_id`, confirmed review points, enough approved questions and approved certificate settings before publication.
- `meta.contentId` is unique per organisation and course version. A version has at most one final assessment and one certificate.
- The question bank on the final assessment lesson is the only stored copy. Knowledge checks in that version store `content.questionRefs`. `programme/bank.ts` expands them on read and collapses them on write. Any future reader, such as the Driver App, must resolve refs against the bank of the same `course_version_id`.
- Published lessons are immutable, so a published exam keeps the bank of its own version.

## Import and editing

`academy_apply_import` writes modules, lessons, duration, audit and an `academy_command_idempotency` record in one transaction. It requires the draft to match the preview, never deletes or moves lessons, keeps saved photographs and never discards saved questions. Replacing the exam or certificate keeps edited questions, rules, approved settings and confirmed review decisions.

`academy_save_draft` applies Studio and workspace edits atomically. Studio sends `expectedRevision` and a stale save returns 409.

Until 005 is applied, the server detects its absence and pauses import and programme edits. Ordinary Studio edits keep the earlier write path.

The old `POST /api/admin/academy/courses/[courseId]/snapshot` route returns 410.

## What is persisted

- Persisted in the draft: imported lessons, photos, review decisions, questions, assessment rules, certificate settings.
- Preview only: learner progress (browser tab), exam simulation (server memory), sample certificates, lifecycle demo and badges.

Official exams and real certificates need the later `academy_attempts` and `academy_certificates` tables. Badges are derived by `earnedBadges` from certificate history and need no table. The first five non-critical questions of each module are practice questions and are excluded from exams.

**OWNER DECISION PENDING:** whether revoking a certificate also ends the badge continuity earned before it. `certifiedSince` applies this provisionally. Certification history is never deleted.
