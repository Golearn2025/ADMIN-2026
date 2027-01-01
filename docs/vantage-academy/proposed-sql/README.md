# Proposed Academy SQL — review only

These files are **not** active migrations.

- Do not copy them into `supabase/migrations/` without owner approval.
- Do not execute them against VL NEW or any other live project.
- Do not register them in `supabase_migrations.schema_migrations`.

## Contents

| File | Purpose |
|---|---|
| `001-academy-foundation.sql` | Smallest proposed first migration |
| `001-academy-foundation-validate.sql` | Read-only validation queries for a later approved apply |
| `001-academy-foundation-rollback.sql` | Recovery notes and drop order if an approved apply must be reversed before live learning data exists |
| `future-deferred.sql` | Separate later proposals: examinations, certificates, accreditation, badges, passport, agreements, rate cards, subscriptions |

Phase 2 may apply `001` only after explicit owner approval.

The complete shareable review copy is `PHASE-2A-COMPLETE-REVIEW.sql`. It is still proposed SQL, not an active migration.
