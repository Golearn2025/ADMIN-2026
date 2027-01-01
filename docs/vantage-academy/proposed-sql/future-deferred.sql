-- DEFERRED PROPOSALS ONLY. Do not execute. Not part of the first Academy migration.
-- Each area needs a separate owner decision and its own later migration.
-- These tables can be added later with CREATE TABLE only. They do not require
-- dropping or rebuilding the Phase 2A foundation.
-- Assessment and certificate rows should reference academy_course_versions.id
-- and academy_enrolments.id. Annual badges should reference drivers.id and/or
-- academy_learners.id, plus the enrolment cycle. Converted learners keep
-- academy_learners.id through linked_driver_id.

-- Formal examinations
-- academy_question_bank
-- academy_question_versions
-- academy_assessment_versions
-- academy_assessment_questions
-- academy_attempts
-- academy_submitted_answers
-- academy_assessment_results

-- Certificate issuance
-- academy_certificates

-- Accreditation and renewal
-- academy_accreditations
-- academy_renewal_cycles

-- Badges
-- academy_badge_rules
-- academy_badge_awards

-- Professional Passport
-- academy_passport_snapshots
-- academy_training_hour_events

-- Digital agreements
-- academy_agreements
-- academy_agreement_acceptances

-- Commercial rate cards
-- Keep using chauffeur_commercial_rates for requested rates.
-- A later Academy commercial catalogue must not determine payout.

-- External subscriptions
-- academy_entitlements
-- academy_subscription_events

-- Production media
-- See 004-academy-media-library.sql. Review only. Do not apply from this file.
-- private Academy storage bucket with signed URLs
-- do not reuse public driver-documents, vehicle-documents or driver-profile-photos
