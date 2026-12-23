# Class A document-security release

This release is independently deployable. It does not include location RLS, kiosk tracking, storage privatisation, CSP changes or Stripe changes.

## Apply order

1. `supabase/migrations/20261222120000_class_a_document_rpc_privileges.sql`
2. `supabase/migrations/20261222121000_class_a_document_rls_and_views.sql`

Admin application routes from branch `2026-12-22-class-a-security` must be deployed with these two migrations.

## Do not include in this release

- `supabase/migrations/20261222122000_class_a_location_rls.sql`
- `supabase/migrations/20261222123000_class_a_driver_profile_privacy.sql`

The profile-privacy migration is a separate follow-up. The location migration stays unapproved until kiosk tracking is identified and tested.

## Rollback

Apply `supabase/migrations/rollback/20261222120000_class_a_rollback.sql` only after an explicit rollback decision. That rollback re-opens the previous document exposures.

## Production status

Not approved for production deployment.
