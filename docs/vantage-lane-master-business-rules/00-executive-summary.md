# 00 — Rezumat executiv

**Specificație:** Vantage Lane Master Business Rules  
**Data reverificării:** 28/12/2026 (după-amiaza, Europe/London)  
**Tip:** specificație Master Business Rules. Faza 1 de implementare locală este în curs de review; producția rămâne nemodificată.  
**Checkpoint Admin local = GitHub `main`:** `3df063e`  
**Ultimul deploy Render confirmat anterior:** `63fa485` — **nu** se presupune că GitHub `main` este Admin-ul deployat.  
**Producție inspectată read-only:** Supabase `VL NEW` (`ruskhucrvjvuuzwlboqn`), Management API, fără afișare de secrete sau PII.

Website-ul, Customer App, experiența de rezervare client, pricing, categoriile customer-facing și munca lui Cristi **nu au fost inspectate** în această fază.

## Verdict

Sistemul operațional există pe bucăți: înregistrare, documente, activare Admin, oferte, acceptare, dispatch, OCR, rapoarte. **Nu există o singură decizie de eligibilitate** aplicată identic în Admin, Supabase, Driver App și notificări.

Catalogul live de 19 modele corespunde clasificării comerciale confirmate. EQS rămâne Executive. i7 rămâne Luxury și electric. Anii live sunt 2023–2026. Culorile confirmate sunt active. `vehicle_category_allowed_colors` este gol și, în implementarea actuală, înseamnă nicio restricție pe categorie.

OCR shadow local este intact: 831/831 procesate, 669 structurate, 110 counterpart, 52 hire, 262 confirmări admin. `decisions.json` și `corrections.json` sunt goale.

## Distincție de medii

| Strat | Stare 28/12/2026 |
|---|---|
| Producție DB | Inspectată read-only. `driver_job_eligibility` **absent**. Ultimele migrări live: `driver_level_v1`, `driver_code_v1`, `dispatch_alert_channels`. |
| Admin local | `main` @ `3df063e`, aliniat cu `origin/main`. Conține eligibility client, MOT operator-due UI, OCR/shadow, rapoarte. |
| Admin GitHub `main` | `3df063e` |
| Admin deployat | Ultimul Render confirmat rămâne `63fa485`. Comportamentul live Render este **UNVERIFIED**. |
| Driver App local | `v5.0-incoming-offer-alerts-docs-gate` @ `51b4115`, working tree murdar pe onboarding, documente, jobs, vehicul. Build-ul de pe telefoane este **UNVERIFIED**. |
| Migrare locală eligibility | `supabase/migrations/20261226180000_driver_job_eligibility_v1.sql` există local și **nu** este aplicată în producție. |
| OCR shadow | Local `.data/ocr-shadow/`. Nu scrie în producție. |

O migrare din Git **nu** este considerată deployată.

## Stare reverificată (fără PII)

| Indicator | Baseline dimineață 28/12 | Reverificare această fază |
|---|---|---|
| Șoferi nedeletați | 139 | 139 |
| Vehicule nedeletate | 114 | 114 |
| Aprobați și activi | 100 | 100 |
| Eligibili `can_receive_jobs` | 80 | 80 |
| Aprobați/activi cu compliance eșuat | 20 | 20 (`expired` 14, `missing` 5, `no_vehicle` 1) |
| DOB completat | 8 / 139 | 8 / 139 |
| Profil extins / bank details | 15 / 139 | 15 / 15 |
| Confirmări admin | 262 | 262 |
| `officially_verified` / DVLA / licence_verifications | 0 / 0 / 0 | 0 / 0 / 0 |
| `driver_job_eligibility` live | absent | absent |
| Automatizări | 27, toate oprite | 27, toate oprite |
| Reminder expirare | 30 / 15 / 1, fără 7 zile | 30 / 15 / 1, fără 7 zile, `enabled=false` |
| OCR shadow | 831 / 669 / 110 / 52 / 262 / 331 | neschimbat; nu s-a resetat |
| Ani / catalog / culori | 2023–2026; 19 modele; 9 culori; allowed colors gol | confirmat |
| Joburi OCR producție failed / processing | 38 / 25 | **42 / 39** (discrepanță; joburile au continuat) |
| Auto-review | approved 35; queued 8 | approved 35; **queued 0; skipped 14; failed 4** |
| Poză profil aprobată la approved/active | 26/100 fără `approved` | 75 `approved`, 25 `pending` |
| Curse viitoare deja asignate | 0 | 0 |

## Ce este confirmat ca business

Vezi `01-confirmed-business-rules.md` (VL-BR-001 … VL-BR-037). Confirmarea de business **nu** înseamnă că implementarea le aplică deja.

## Ce este inconsistent sau lipsă

Inventarul din `02-current-system-rules-inventory.md` conține **128** reguli (`VL-BR-001` … `VL-BR-128`). Confirmate de business: 37. Clasificare principală de implementare: CONSISTENT 47, CONFLICTING 50, MISSING 23, DECISION REQUIRED 4, UNVERIFIED 4. Conflictele între componente sunt în `03`. Deciziile reale rămase: 20, în `16`.

Puncte operaționale principale:

- Activarea, vizibilitatea curselor, acceptarea, dispatch-ul și rapoartele nu citesc aceeași regulă.
- Driver App cere counterpart și 4 poze; DB le marchează opționale.
- V5C se încarcă ca un singur fișier; paginile 2 și 3 sunt confirmate obligatorii.
- MOT live folosește expirarea certificatului. Logica locală TfL calculează 6 luni de la data testului. Manualul oficial TfL V20 (martie 2026) leagă al doilea MOT de **data acordării licenței**.
- Un vehicul neconform blochează tot șoferul în `driver_compliance_v3`.
- Politica de 4 ani de la 01/01/2027 este implementată local, efectivă pe dată. Producția încă folosește `year - 3`. Dacă producția rămâne neschimbată, la 01/01/2027 intervalul ar deveni 2024–2027, nu 2023–2027.
- Verificarea oficială lipsește. OCR match nu este verificare oficială.
- Securitatea (acceptare, storage public, secret cron) rămâne blocker de producție, remediere amânată.

## Ce nu s-a făcut

Faza 1 este implementată local. Nicio scriere în producție. Niciun push, deploy, OCR bulk, activare, aprobare de documente, notificare, creare/acceptare cursă. Confirmările admin și shadow OCR au fost păstrate. Nu s-au generat imagini specimen. Faza 2 nu a început.

## Hartă livrabile

`00` … `23` în `docs/vantage-lane-master-business-rules/`. Masterul reconciliat este `20-master-business-rules.md`. Deciziile VL-DEC-001 … VL-DEC-020 sunt **APPROVED**. Tracking-ul de implementare este în `22`. Faza 1 locală este în `23`.
