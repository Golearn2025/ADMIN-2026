# Phase 6D proposed corrections

This report lists production data issues found during Phase 6D. No production rows were rewritten.

## Vehicle display

- Active vehicles with `model_id`: catalogue coverage is complete for active vehicles.
- Damaged OCR fragments were found in `vehicles.make` for 28 rows. Admin display now prefers the catalogue label from `model_id` and does not replace the catalogue with OCR prose.
- Proposed correction, pending authorization: rewrite only the damaged `make` values from the catalogue, after a backup.

## Licensing authority

- Unreadable table values were counted on PCO and PHV rows. OCR fragments such as short non-authority phrases are no longer treated as a named council.
- Display uses named, verifiable authority evidence. OCR fragments are not promoted to confirmed authority.
- Proposed correction, pending authorization: review unreadable `issuing_authority` table values against PCO/PHV evidence. Do not bulk-confirm OCR text.

## MOT consistency

- Review, fleet and auto-approval now use the same `resolveMotOperatorDue` inputs, including PHV grant date and named authority.
- Registration differences must be compared across declared, OCR, V5C, PHV, insurance and VIN where present. A plate change is not assumed to be a wrong document.

## OCR jobs

- Two OCR jobs remain `processing`.
- Last completed OCR job: 30/12/2026 14:38 UTC.
- No production OCR retry was started in this phase.
