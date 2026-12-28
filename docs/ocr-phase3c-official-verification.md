# Phase 3C — Official verification feasibility

This note is separate from OCR extraction and administrator confirmation. No official verification has been performed. No scraping is proposed.

## DVLA driving entitlement

- Official services: GOV.UK View driving licence, check code issued to the driver, and DVLA Access to Driver Data (ADD) for authorised organisations.
- Authorised access: ADD requires a DVLA contract, organisation credentials, and a lawful purpose. A check code is driver-consented and short-lived.
- Consent: the driver must generate or share a check code, or the organisation must hold ADD authority.
- Automation limits: check codes expire; ADD is not a public API for unrestricted lookup. Photocard or counterpart OCR does not prove current entitlement.
- Current system: keep `external_verification_required` until an authorised check is recorded.

## DVSA MOT

- Official service: DVSA MOT History API.
- Authorised access: API key issued by DVSA after registration.
- Consent: vehicle registration is sufficient for public MOT history; no driver consent is required for the public MOT status.
- Automation limits: rate limits, registration matching, and the difference between a MOT certificate image and the live DVSA record.
- Current system: OCR of a VT20 certificate is not official DVSA verification.

## TfL driver licence

- Official service: TfL taxi and private hire licensing records, available to the licensee and through TfL licensing processes.
- Authorised access: no general public API for operator bulk verification was identified for unrestricted automation.
- Consent: driver identity and licence number checks must follow TfL licensing rules.
- Automation limits: badge photos and screenshots are not official confirmation. A badge without a printed expiry date does not prove the underlying licence has no expiry requirement.
- Current system: keep official TfL verification separate from OCR.

## TfL vehicle licence

- Official service: TfL private hire vehicle licensing records.
- Authorised access: operator checks through TfL licensing channels, not by scraping public pages.
- Consent: vehicle keeper or operator authority may be required depending on the check.
- Automation limits: a V5C or vehicle photo does not prove a current TfL PHV licence.
- Current system: OCR extraction remains separate from licence status.

## Other licensing authorities

- Official services: each council publishes its own licensing register or enquiry route. Hertsmere, Surrey Heath, Reigate and Banstead, and other authorities do not share one API.
- Authorised access: written authority or portal credentials where the council provides them.
- Consent: follow the issuing authority's rules.
- Automation limits: layouts differ; unknown templates must be validated before any automated compliance decision.
- Current system: administrator confirmation is not official authority verification.

## Recommendation

Keep three layers:

1. OCR extraction.
2. Administrator confirmation.
3. Official verification through authorised services only.

Do not mark official verification complete from OCR, a photocard in the counterpart slot, or a V5C in the hire-agreement slot.
