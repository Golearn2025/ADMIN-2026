# Proposed Academy SQL — review only

These files are **not** active migrations.

- Do not copy them into `supabase/migrations/` without owner approval.
- Do not execute them against VL NEW or any other live project.
- Do not register them in `supabase_migrations.schema_migrations`.
- Phase 2A is not approved. Phase 2B is not authorised.
- `003-*` files remain the review copies. The applied history file is `supabase/migrations/20270101160238_academy_atomic_draft_course.sql` and must not be executed again.
- `004-*` files remain the review copies. The applied history file is `supabase/migrations/20270101200650_academy_media_library.sql` and must not be executed again.
- `005-*` files remain the review copies. The applied history file is `supabase/migrations/20270102053748_academy_content_import.sql` and must not be executed again.

## Contents

| File | Purpose |
|---|---|
| `001-academy-foundation.sql` | Phase 2A.2 proposed first migration |
| `001-academy-foundation-preflight.sql` | Read-only live checks before a later approved apply |
| `001-academy-foundation-validate.sql` | Read-only validation queries after a later approved apply |
| `001-academy-foundation-rollback.sql` | Drop order if an approved apply must be reversed before live learning data exists |
| `001-academy-foundation-recovery.md` | Transaction, preflight, rollback and post-history recovery plan |
| `001-academy-foundation-local-stub.sql` | Disposable local identity stub for executable tests only |
| `001-academy-foundation-tests.sql` | Executable positive and negative PostgreSQL tests |
| `run-local-postgres-tests.sh` | Local disposable runner. Never points at production |
| `PERMISSIONS.md` | Grant matrix and database versus application guarantees |
| `CONVERSION-LIFECYCLE.md` | Learner-to-driver lifecycle |
| `future-deferred.sql` | Separate later proposals: examinations, certificates, accreditation, badges |
| `RELATIONSHIPS.md` | Relationship diagram for the nine foundation tables |
| `003-academy-atomic-draft-course.sql` | Proposed incremental RPC for atomic draft-course creation |
| `003-academy-atomic-draft-course-preflight.sql` | Read-only checks before a later approved apply |
| `003-academy-atomic-draft-course-validate.sql` | Read-only checks after a later approved apply |
| `003-academy-atomic-draft-course-recovery.sql` | Non-destructive revoke; drop only if unused |
| `003-academy-atomic-draft-course-recovery.md` | Recovery plan for the incremental RPC |
| `003-chauffeur-foundation-draft-payload.json` | Unpublished 12-module Foundation payload. Not executed |
| `004-academy-media-library.sql` | Phase 2C.2 final media library migration: categories, upload journal, file protection. Applied as `20270101200650` |
| `004-academy-media-library-preflight.sql` | Read-only checks before a later approved media apply |
| `004-academy-media-library-validate.sql` | Read-only checks after a later approved media apply |
| `004-academy-media-storage-provisioning.md` | Approval and Storage API provisioning procedure for `academy-media` |
| `004-academy-media-library-rollback.sql` | Rollback, refused once any upload exists |
| `004-academy-media-library-tests.sql` | Local-only SQL tests for 004 |
| `run-local-media-tests.sh` | Runs the 004 tests on a throwaway local cluster |

The complete shareable review copy is `PHASE-2A-COMPLETE-REVIEW.sql`. It is still proposed SQL, not an active migration.
