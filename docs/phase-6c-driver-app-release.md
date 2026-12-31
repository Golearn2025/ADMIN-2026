# Phase 6C Driver App release notes

These notes describe Driver App work that remains unpublished. No native build and no store release were made in Phase 6C.

## Already present in the unpublished Driver App worktree

- Four required vehicle photographs: exterior front, exterior rear, interior front, interior rear.
- MOT exemption uses `vehicles.first_registration_date`.
- A missing first registration does not force a dummy MOT upload. The dossier can be sent for review.
- OCR after upload records intent and relies on the production `enqueue_document_auto_review` path.

## Must be included in the next joint App Store and Google Play release

- Keep the four required photographs. Exterior Side remains optional leftover labelling and must not become mandatory.
- Keep confirmed MOT exemption without requiring a fictional MOT file.
- Read first registration from the confirmed operational date. OCR recovery in Admin writes `ocr_extracted` only and does not update `vehicles.first_registration_date`.
- Keep OCR as a proposal. Driver confirmation remains separate from Admin confirmation.
- Do not publish this release from Phase 6C.

## Compatibility limits

- Production table first registration is present on 42 of 114 vehicles.
- Admin recovered 30 V5C first registration dates into OCR only.
- Live Driver App behaviour stays unchanged until a later authorised release.
