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
| Proposed schema | `docs/vantage-academy/proposed-sql/005-*` |

## Storage on the applied schema

All extensions live in `academy_lessons.content`: `meta` (stable content ID, temporary photo, review points), `objective`, `questions`, and per-answer `feedback`. The question bank and rules sit on the final assessment lesson, and certificate settings on the certificate lesson.

`academy_lessons_image_media_check` requires `media_id` on image rows, and the template check accepts only templates 01–09. `programme/storage.ts` therefore stores image lessons that have only a temporary photo, and templates 10 and 11, as `template = 'text'` with the real type in `content.storedTemplate`. Attaching a permanent photo rewrites the row as `image`. Every repository read goes through `snapshotFromRows`, which decodes it. Any future reader, such as the Driver App, must do the same.

## Import

Hosted import writes one module at a time and is not atomic. Deterministic lesson IDs prevent duplicates, updates check `updated_at`, and running the import again completes an interrupted one. Migration 005 proposes an atomic function.

## What is persisted

- Persisted in the draft: imported lessons, photos, review decisions, questions, assessment rules, certificate settings.
- Preview only: learner progress (browser tab), exam simulation (server memory), sample certificates, lifecycle demo and badges.

Official exams, real certificates and badges need migration 005 and server wiring to its functions. The first five non-critical questions of each module are practice questions and are excluded from exams.
