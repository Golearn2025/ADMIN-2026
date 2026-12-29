# 22 — Implementation tracking

**Fază curentă:** 3 finală — corecții de acceptanță locale  
**Status Faza 1:** LOCAL ACCEPTED, cu limitări; producția nu este finalizată  
**Status Faza 2:** LOCAL ACCEPTED, cu limitări; producția nu este finalizată  
**Status Faza 3:** LOCAL COMPLETE, cu corecții finale de acceptanță; netrimisă în producție  
**Status Faza 3B:** LOCAL COMPLETE; review vizual final în `phase-3-final-visual-review/`  
**Checkpoint Faza 1 Admin:** `06b471a`  
**Checkpoint Faza 2 Admin:** `049fee9`  
**Checkpoint Faza 3 Admin:** `81c305d`  
**Checkpoint Faza 3B Admin:** `39533e7`  
**Diff Driver App Faza 1:** `24-phase-1-driver-app-diff.md`  
**Producție:** nemodificată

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
| 4 Driver Profile & Onboarding | NOT STARTED | |
| 5 Compliance & Activation | NOT STARTED | |
| 6 Job Eligibility & Dispatch | NOT STARTED | Compatibilitatea 7 Series/i7 rămâne aici, plus coordonare Cristi pentru booking ids |
| 7 Expiry & Automation | NOT STARTED | |
| 8 Verification & Reporting | NOT STARTED | |
| 9 Existing Fleet Remediation | NOT STARTED | |
| 10 Testing & Release | NOT STARTED | |

## Dependențe deschise din Faza 1

- Migrarea de vechime a vehiculelor în producție, înainte de 01/01/2027. Autorizare separată. Nu așteaptă cele zece faze.
- Deploy Admin în producție.
- Verificarea build-urilor native Driver App iOS/Android.
- Enforcement centralizat de eligibilitate în Faza 6.
- Verificarea anului și culorii V5C: review local în Faza 3; `first_registration_date` se populează doar din dovada documentului.
- Popularea `first_registration_date` în producție rămâne neexecutată.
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

- Faza 1 pregătită, neaplicată: `supabase/migrations/20261228120000_vehicle_age_policy_v1.sql`
- Faza 2 pregătită, neaplicată: `supabase/migrations/20261228180000_document_field_resolver_v1.sql`
- Rollback Faza 2: `supabase/migrations/rollback/20261228180000_document_field_resolver_v1_rollback.sql`
- Aplicată în producție: **nu**

## Producție

Nicio migrare, niciun import OCR, niciun deploy, niciun push.
