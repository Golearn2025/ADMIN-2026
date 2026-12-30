-- Rollback for prepared Phase 4 National Insurance migration.
-- Do not run in production without authorisation.
-- Does not drop compliance_driver_register.national_insurance_number.

DROP FUNCTION IF EXISTS public.driver_declare_national_insurance(text, boolean);
DROP FUNCTION IF EXISTS public.driver_get_own_national_insurance();
DROP TABLE IF EXISTS public.driver_national_insurance_audit;

ALTER TABLE public.compliance_driver_register
  DROP CONSTRAINT IF EXISTS compliance_driver_register_nino_status_chk;

ALTER TABLE public.compliance_driver_register
  DROP COLUMN IF EXISTS national_insurance_status,
  DROP COLUMN IF EXISTS national_insurance_review_reason;
