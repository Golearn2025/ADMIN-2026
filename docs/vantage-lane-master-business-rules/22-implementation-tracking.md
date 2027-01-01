# 22 — Implementation tracking

**Fază curentă:** 6F — clasificare ciclu de viață, reguli reale de eligibilitate și enforcement în producție  
**Status Faza 1:** integrată în Admin  
**Status Faza 2:** integrată în Admin  
**Status Faza 3:** integrată în Admin  
**Status Faza 3B:** integrată în Admin  
**Status Faza 4:** acceptată și integrată în Admin  
**Status Faza 5:** acceptată la 30/12/2026, fără enforcement  
**Faza 6:** 6E publicată; 6F aplică regulile și enforcement-ul SQL. Interfața Admin 6F intră live după deploy-ul Render al owner-ului  
**Checkpoint Faza 1 Admin:** `06b471a`  
**Checkpoint Faza 2 Admin:** `049fee9`  
**Checkpoint Faza 3 Admin:** `81c305d`  
**Checkpoint Faza 3B Admin:** `39533e7`  
**Checkpoint Faze 1–4 Admin:** `6cbf19d`  
**Checkpoint Faza 5 Admin:** `d47f51d`  
**Checkpoint Faza 6 Admin:** `7bd1e09`  
**Versiune de lucru:** `2027-01-01-v1.23`  
**Diff Driver App Faza 1:** `24-phase-1-driver-app-diff.md`  
**Producție:** VL NEW actualizată la 30/12/2026 pentru migrări, import OCR permis și coloane goale. VL-DEC-005 nu cere scriere nouă în DB: `required_documents` păstrează pozele ca opționale, iar Exterior Side nu există în inventarul live.  
**Git:** două branch-uri în curs — `2026-12-31-v1.22` (Academy) și `2027-01-01-v1.23` (Admin). Nu se creează un branch nou pentru fiecare fază. Dezvoltarea rămâne pe branch-ul și worktree-ul asignate, cu commit-uri incrementale. Înainte de integrare se verifică `origin/main` și se păstrează munca lui Cristian și a celorlalți agenți. După o integrare aprobată se continuă pe același branch. `main` este rezervat pentru release-uri de producție validate. Un branch nou se creează doar cu aprobarea explicită a owner-ului. Vezi `AGENTS.md` și `docs/git-workflow.md`.

## Decizii

VL-DEC-001 … VL-DEC-020: **APPROVED** la 28/12/2026. Vezi `16-business-decisions-required.md`.

VL-DEC-005, corecție finală 30/12/2026: exact cele patru fotografii originale — Exterior Front, Exterior Rear, Interior Front, Interior Rear. Exterior Side nu este necesară. Contorul este 4/4. Fotografia de profil rămâne obligatorie separat.

## Faze

| Fază | Status | Note |
|---|---|---|
| 1 Vehicle Age & Catalogue | INTEGRATED | Până la 31/12/2026 intervalul este 2023–2026; din 01/01/2027 devine 2023–2027 |
| 2 Single Source of Truth & OCR | INTEGRATED | Resolver unic, straturi declared / ocr_extracted / admin_confirmed / officially_verified |
| 3 Document Standards & Admin | INTEGRATED | Scheme, review unificat, fotografii obligatorii separate de 5+4 |
| 3B Admin usability & status | INTEGRATED | Dimensiuni de status, identity/address/optional evidence |
| 3 final acceptance | INTEGRATED | Fotografii obligatorii, standarde `2026-12-29.phase3.v2` |
| 4 Driver Profile & Onboarding | ACCEPTED | Reconciliere 831, NINo canonic, Driver App local nepublicat |
| 5 Compliance & Activation | ACCEPTED WITHOUT ENFORCEMENT | SSOT flotă, coadă admin, matrice auto-approval. Enforcement neactivat |
| 6 Job Eligibility & Dispatch | 6F SQL ENFORCEMENT APPLIED | Motorul central decide ofertele, acceptarea și pornirea cursei. Admin 6F necesită deploy Render. |
| 7 Expiry & Automation | NOT STARTED | |
| 8 Verification & Reporting | NOT STARTED | |
| 9 Existing Fleet Remediation | NOT STARTED | |
| 10 Testing & Release | NOT STARTED | |

## Dependențe deschise din Faza 1

- Migrarea de vechime a vehiculelor este aplicată în producție la 30/12/2026. Până la 31/12/2026 intervalul live este 2023–2026; din 01/01/2027 devine 2023–2027.
- Deploy Admin în producție, manual din Render, după confirmarea că `main` conține versiunea validată.
- Verificarea build-urilor native Driver App iOS/Android, separat de Admin.
- Enforcement-ul SQL 6F este aplicat pe acceptare, oferte și pornirea cursei. Interfața Admin 6F rămâne în așteptarea deploy-ului Render.
- Compatibilitatea BMW 7 Series / i7 în Faza 6.
- Statisticile EV de compliance și eligibilitate în Fazele 5–6, fără enforcement.
- Producția încă folosește regula veche `year - 3` în unele căi live.

## Faza 2 — reguli

| ID | Regulă | Status implementare |
|---|---|---|
| SSOT | Un resolver de câmp la nivel de field | Implementat |
| Straturi | declared / ocr_extracted / admin_confirmed / officially_verified | Păstrate |
| OCR | Propunere neconfirmată | Nu este valoare operațională |
| Confirmări | OCR nu suprascrie confirmarea sau verificarea oficială | Resolver + import |
| Oficial stale | Verificarea de pe o versiune anterioară nu câștigă | Resolver + SQL |
| Citiri | Profile, Documents Centre, Dossier, OCR Review, compliance, TfL | Același payload operațional |
| Scrieri | Corecțiile admin trec printr-un singur write path | `applyAdminCorrection` |
| Import | 831 documente, fără rescan | Reconciliere de producție înregistrată |

## Migrări

- Faza 1 aplicată în producție la 30/12/2026: `supabase/migrations/20261228120000_vehicle_age_policy_v1.sql`
- Faza 2 aplicată în producție la 30/12/2026: `supabase/migrations/20261228180000_document_field_resolver_v1.sql`
- Rollback Faza 2: `supabase/migrations/rollback/20261228180000_document_field_resolver_v1_rollback.sql`
- Aplicată în producție: **da**, pentru Faza 1 și Faza 2
- Faza 6 aplicată aditiv în producție la 30/12/2026: `supabase/migrations/20261230120000_phase6_unified_eligibility_v1.sql`
- `driver_job_eligibility` și `admin_fleet_eligibility_v1` există în VL NEW. Enforcement-ul nu este activ. Acceptarea, ofertele și dispatch-ul live rămân neschimbate.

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
- `drivers.middle_name` există în producție
- Registru compliance: NINo canonic `compliance_driver_register.national_insurance_number`; valorile lipsă nu se inventează
- Confirmarea șoferului este declared evidence; `admin_confirmed` și `officially_verified` rămân protejate
- Stack local / Docker oprite; nu se repornesc pentru această versiune
- Driver App rămâne local, nepublicat

## Faza 5 — note

- Acceptată la 30/12/2026 fără enforcement.
- Sursa unică de status flotă: `loadFleetDriverStatuses()`.
- Coadă unică de lucru administrator, fără activare automată de enforcement.
- `driver_accept_job` live nu verifică compliance Phase 5.
- Discrepanța live 100 / 89 / 80 rămâne pentru că view-urile de producție nu folosesc încă SSOT-ul Phase 5.
- VL-DEC-005: Exterior Side nu blochează; fotografiile și aprobările existente se păstrează.

## Producție

Migrări Faza 1–4 aplicate. Reconcilierea documentelor 831 este scrisă în producție ca propuneri OCR și excepții. Confirmări 263 neschimbate. Faza 6 este publicată în Admin și citește motorul central din producție. Enforcement-ul live rămâne oprit. OCR nu se reia în această versiune.
