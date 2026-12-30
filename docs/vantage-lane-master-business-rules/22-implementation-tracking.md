# 22 — Implementation tracking

**Fază curentă:** 4 — Driver Profile & Onboarding, în curs  
**Status Faza 1:** LOCAL ACCEPTED, cu limitări; producția nu este finalizată  
**Status Faza 2:** LOCAL ACCEPTED, cu limitări; producția nu este finalizată  
**Status Faza 3:** LOCAL COMPLETE, cu corecții finale de acceptanță; netrimisă în producție  
**Status Faza 3B:** LOCAL COMPLETE; review vizual final în `phase-3-final-visual-review/`  
**Status Faza 4:** IN PROGRESS; neacceptată. Raport: `docs/vantage-lane-phase-4/06-phase-4-final-acceptance-report.md`. Reconciliere 831: `docs/vantage-lane-phase-4/07-ocr-831-document-reconciliation.md`. OCR nu este declarat finalizat. NINo rămâne 0. Faza 5 neîncepută  
**Checkpoint Faza 1 Admin:** `06b471a`  
**Checkpoint Faza 2 Admin:** `049fee9`  
**Checkpoint Faza 3 Admin:** `81c305d`  
**Checkpoint Faza 3B Admin:** `39533e7`  
**Diff Driver App Faza 1:** `24-phase-1-driver-app-diff.md`  
**Producție:** VL NEW actualizată la 30/12/2026 pentru migrări, import OCR permis și coloane goale; fără push/deploy

## Decizii

VL-DEC-001 … VL-DEC-020: **APPROVED** la 28/12/2026. Vezi `16-business-decisions-required.md`.

## Faze

| Fază | Status | Note |
|---|---|---|
| 1 Vehicle Age & Catalogue | LOCAL ACCEPTED | Limitări și dependențe deschise mai jos |
| 2 Single Source of Truth & OCR | LOCAL ACCEPTED | Resolver unic, citiri/scrieri unificate, dry-run import |
| 3 Document Standards & Admin | LOCAL COMPLETE | 12 scheme, review unificat, fotografii obligatorii separate de 5+4 |
| 3B Admin usability & status | LOCAL COMPLETE | Dimensiuni de status, identity/address/optional evidence, V5C comparison |
| 3 final acceptance | LOCAL COMPLETE | Fotografii obligatorii, By Document status, standarde `2026-12-29.phase3.v2` |
| 4 Driver Profile & Onboarding | IN PROGRESS | Neacceptată. Raport final de lucru în `docs/vantage-lane-phase-4/06-phase-4-final-acceptance-report.md` |
| 5 Compliance & Activation | NOT STARTED | |
| 6 Job Eligibility & Dispatch | NOT STARTED | Compatibilitatea 7 Series/i7 rămâne aici, plus coordonare Cristi pentru booking ids |
| 7 Expiry & Automation | NOT STARTED | |
| 8 Verification & Reporting | NOT STARTED | |
| 9 Existing Fleet Remediation | NOT STARTED | |
| 10 Testing & Release | NOT STARTED | |

## Dependențe deschise din Faza 1

- Migrarea de vechime a vehiculelor este aplicată în producție la 30/12/2026. Până la 31/12/2026 intervalul live este 2023–2026; din 01/01/2027 devine 2023–2027.
- Deploy Admin în producție.
- Verificarea build-urilor native Driver App iOS/Android.
- Enforcement centralizat de eligibilitate în Faza 6.
- Verificarea anului și culorii V5C: review local în Faza 3; `first_registration_date` se populează doar din dovada documentului.
- `vehicles.first_registration_date` există în producție; 42 vehicule au fost completate din V5C unde coloana era goală.
- Compatibilitatea BMW 7 Series / i7 în Faza 6.
- Statistici EV de compliance și eligibilitate în Fazele 5–6.
- Statisticile EV provizorii nu sunt compliance operațional verificat.
- Producția încă folosește regula veche `year - 3`.

## Faza 2 — reguli

| ID | Regulă | Status implementare locală |
|---|---|---|
| SSOT | Un resolver de câmp la nivel de field | Implementat local |
| Straturi | declared / ocr_extracted / admin_confirmed / officially_verified | Păstrate |
| OCR | Propunere neconfirmată | Nu mai este valoare operațională |
| Confirmări | OCR nu suprascrie confirmarea sau verificarea oficială | Resolver + import |
| Oficial stale | Verificarea de pe o versiune anterioară nu câștigă | Resolver + SQL pregătit |
| Citiri | Profile, Documents Centre, Dossier, OCR Review, compliance, TfL | Același payload operațional |
| Scrieri | Corecțiile admin trec printr-un singur write path | `applyAdminCorrection` |
| Import | 831 shadow, fără rescan | Dry-run local; producția neatinsă |

## Migrări

- Faza 1 aplicată în producție la 30/12/2026: `supabase/migrations/20261228120000_vehicle_age_policy_v1.sql`
- Faza 2 aplicată în producție la 30/12/2026: `supabase/migrations/20261228180000_document_field_resolver_v1.sql`
- Rollback Faza 2: `supabase/migrations/rollback/20261228180000_document_field_resolver_v1_rollback.sql`
- Aplicată în producție: **da**, pentru Faza 1 și Faza 2

## Faza 4 — note

- Matrice flotă sanitizată: `docs/vantage-lane-phase-4/fleet-coverage-matrix.json`
- Dry-run import OCR: `docs/vantage-lane-phase-4/ocr-import-dry-run.json`
- Import producție 30/12/2026: 274 safe + 109 protected_confirmation, doar stratul `ocr_extracted`. Review/unsupported neimportate atunci. Rânduri OCR 664 → 760. Confirmări admin 263 păstrate.
- Reconciliere 30/12/2026: toate cele 831 au rând `ocr_extracted` de producție, inclusiv cele 263 confirmate istoric. Confirmările istorice nu sunt ground truth. 71 rezultate care erau doar locale au fost salvate. Identity/address/bank au primit extracție țintită. Raport: `07-ocr-831-document-reconciliation.md`.
- Raport implementare locală: `docs/vantage-lane-phase-4/05-phase-4-local-implementation.md`
- Raport acceptanță: `docs/vantage-lane-phase-4/06-phase-4-final-acceptance-report.md`
- Migrări Faza 4 aplicate în producție la 30/12/2026:
  - `supabase/migrations/20261229120000_phase4_photo_slots_and_profile_v1.sql`
  - `supabase/migrations/20261229133000_phase4_driver_declared_and_ocr_rls_v1.sql`
  - `supabase/migrations/20261229150000_phase4_national_insurance_v1.sql`
- `drivers.middle_name` există în producție; 20 completate, 120 încă goale
- Registru compliance: 106 rânduri create pentru adresă/DOB/postcod goale; NINo rămâne 0, neinventat
- Confirmarea șoferului este declared evidence; `admin_confirmed` și `officially_verified` rămân protejate
- Stack local / Docker oprite la 30/12/2026; nu mai sunt folosite pentru această continuare
- Faza 5 nu a început

## Producție

Migrări Faza 1–4 aplicate. Reconcilierea documentelor 831 este scrisă în producție ca propuneri OCR și excepții. Confirmări 263 neschimbate. Joburile OCR au fost ignorate la cererea product owner. Niciun deploy, niciun push. OCR nu este declarat finalizat.
