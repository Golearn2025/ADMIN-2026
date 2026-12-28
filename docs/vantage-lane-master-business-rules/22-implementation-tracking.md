# 22 — Implementation tracking

**Fază curentă:** 1 — Vehicle Age & Catalogue  
**Status Faza 1:** implementare locală, netrimisă în producție  
**Checkpoint de pornire:** Admin `3df063e`  
**Producție:** nemodificată

## Decizii

VL-DEC-001 … VL-DEC-020: **APPROVED** la 28/12/2026. Vezi `16-business-decisions-required.md`.

## Faze

| Fază | Status | Note |
|---|---|---|
| 1 Vehicle Age & Catalogue | LOCAL COMPLETE, awaiting review | Rollover 2027, catalog, culori, EV stats |
| 2 Single Source of Truth & OCR | NOT STARTED | Așteaptă aprobare Faza 1 |
| 3 Document Standards & Admin | NOT STARTED | |
| 4 Driver Profile & Onboarding | NOT STARTED | |
| 5 Compliance & Activation | NOT STARTED | |
| 6 Job Eligibility & Dispatch | NOT STARTED | Compatibilitatea 7 Series/i7 rămâne aici, plus coordonare Cristi pentru booking ids |
| 7 Expiry & Automation | NOT STARTED | |
| 8 Verification & Reporting | NOT STARTED | |
| 9 Existing Fleet Remediation | NOT STARTED | |
| 10 Testing & Release | NOT STARTED | |

## Faza 1 — reguli

| ID | Regulă | Status implementare locală |
|---|---|---|
| VL-BR-013 | Politica de 4 ani din 01/01/2027 | Implementată local, efectivă pe dată |
| VL-BR-014 | 2023–2026 până la 31/12/2026 | Păstrată |
| VL-BR-018 | EV identificabil independent | Catalog + statistici interne |
| VL-BR-025 | Catalog 19 modele | Păstrat |
| VL-BR-026 | 9 culori aprobate | Păstrate; Grey/Gray normalizat |
| VL-BR-027 | Categoria derivată din model | API + trigger local |
| VL-BR-031 | Hybrid ≠ full electric | Clasificare locală |
| VL-BR-054 | Fără restricții extra de culoare | Păstrat; culorile neaprobate scoase din dropdown Admin |
| VL-BR-055 | Grey vs Gray | Normalizat |
| VL-BR-057 / VL-BR-058 | Ani hardcoded și trigger pe orice UPDATE | Înlocuite local |
| VL-DEC-015 | An declarat separat de first registration | Coloană `vehicles.first_registration_date` pregătită local, nepopulată |
| VL-DEC-016 | Fără substituții extra | Neschimbat; enforcement compatibilitate rămâne Faza 6 |

## Fișiere și obiecte

Vezi raportul de fază din conversație și `23-phase-1-rollout.md`.

## Migrări

- Pregătită: `supabase/migrations/20261228120000_vehicle_age_policy_v1.sql`
- Rollback: `supabase/migrations/rollback/20261228120000_vehicle_age_policy_v1_rollback.sql`
- Aplicată local: **nu** — nu există Postgres local pornit
- Aplicată în producție: **nu**

## Teste

- `npx tsx --test lib/vehicles/year-policy.test.ts` — 8/8 pass
- `npx tsc --noEmit` — pass
- Postgres izolat pe 55432: funcțiile SQL acceptă 2023–2026 la 31/12/2026 23:30 London, 2023–2027 la 01/01/2027, 2024–2028 la 01/01/2028; 2022 este respins în 2026
- Trigger izolat: EQS derivă Executive, `Gray` devine `grey`, INSERT 2022 este respins, UPDATE de status pe an 2022 neschimbat reușește
- Admin local `:3002/vehicles`: Add Vehicle și Edit Vehicle arată anii 2026–2023, catalogul de 19 modele, EQS Executive, i7 Luxury, culorile Black/White/Silver/Grey/Blue/Green/Brown/Champagne/Red. Nicio scriere de vehicul nu a fost trimisă.
- Migrarea nu a fost aplicată pe schema completă de producție

## Limitări

- Producția încă folosește `year-3`
- `driver_app_vehicle.is_valid_year` va folosi politica nouă după migrare. Un overload `driver_accept_job` citește `driver_app_vehicle.can_receive_jobs`. `driver_job_offers_v2`, `driver_compliance_v3` și celălalt overload `driver_accept_job` nu verifică anul; enforcement-ul unic de eligibilitate rămâne Faza 6
- Compararea V5C/poze pentru culoare și an rămâne review, fără OCR SSOT din Faza 2
- Statisticile EV „compliant/eligible” folosesc acum anul acceptat și flota ready; motorul central de compliance vine în Faza 5/6
- Popularea `first_registration_date` din V5C rămâne pentru fazele de documente

## Producție

Nicio migrare, niciun deploy, niciun push.
