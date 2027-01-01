# Phase 6F Release Candidate — checkpoint local

**Status:** Release Candidate local, neaprobat pentru producție.  
**Decizie operațională:** NO-GO.  
**Branch:** `2027-01-01-v1.23`  
**Worktree:** `/Users/kkk/CascadeProjects/ADMIN-2026`  
**Bază:** `674b60ae3302deca14aeece68a38c23311603238`  
**SQL RC:** pregătit local, neaplicat.  
**Producție:** neschimbată de acest checkpoint.

Acest document înregistrează checkpoint-ul local Phase 6F RC. Nu autorizează push, merge, deploy Render, aplicarea migrărilor, publicarea Driver App sau GO operațional.

## Ce conține checkpoint-ul

- Single Source of Truth: Job Eligibility vine din motorul central. `can_receive_jobs` rămâne flag de compatibilitate pentru aplicațiile instalate.
- Separare între Legal Compliance, Vantage Lane Commercial Standards, Administrative Review, Internal Non-Blocking Requirements și Job Eligibility.
- Needs Attention pe proprietar de acțiune: Admin, Driver, Both, Internal Follow-up, No Action Required.
- Workspace unificat de rezolvare, MOT Needs Review până la PASS confirmat, Save and next problem / Save and Next Driver.
- Pregătire locală pentru booking lifecycle și identitate RPC.
- Migrare SQL propusă și rollback, neaplicate.

Regulile owner rămân neschimbate: MOT PASS confirmat când MOT este necesar; patru fotografii de vehicul și fotografia de profil aprobată pentru Ready; assessment separat de eligibilitatea operațională; fără relaxarea regulilor; fără schimbarea politicii de vechime.

## Blockere rămase

1. Job Ready rămâne 0.
2. Există 5 diferențe live între Compliance Status SQL și TypeScript.
3. SQL-ul RC propus nu a fost aplicat.
4. Compatibilitatea Driver App cere testare end-to-end autentificată pe aplicația instalată.
5. Politica de verificare oficială a permisului rămâne nerezolvată față de obligațiile TfL.
6. Lipsește un workspace dedicat pentru incidentele de eligibilitate.
7. Utilizarea work queue pe mobil rămâne nerezolvată.
8. Daily Admin Decisions rămâne 107.
9. Păstrarea datelor la rollback trebuie verificată înainte de orice aplicare.

## Rollback — analiză statică, neexecutată

Rollback-ul propus `supabase/migrations/rollback/20270101140000_phase6f_rc_ssot_lifecycle_rpc_rollback.sql`:

- restaurează corpurile 6F pentru eligibilitate, acceptare și update de status;
- restaurează `normalize_licence_authority` live;
- restaurează grant-urile `PUBLIC` / `anon` pe acceptare și update de status;
- execută `DROP TABLE IF EXISTS public.job_eligibility_incidents`.

Consecință: dacă migrarea RC ar fi fost aplicată și ar fi înregistrat incidente, rollback-ul ar **șterge** rândurile din `job_eligibility_incidents`.

`record_job_eligibility_incident` scrie și în `audit_logs`. Rollback-ul **nu** șterge `audit_logs`. Istoricul din `audit_logs` ar rămâne, dar evidența dedicată din tabela de incidente ar fi pierdută.

Această analiză este statică. Rollback-ul nu a fost executat. Păstrarea datelor nu a fost verificată pe o bază izolată.

## Compatibilitate migrare — analiză statică

Semnăturile păstrate:

- `driver_accept_job(p_leg_id uuid, p_driver_id uuid DEFAULT NULL)`
- `driver_accept_job(p_driver_id uuid, p_vehicle_id uuid, p_booking_leg_id uuid)`
- `driver_update_job_status(p_leg_id uuid, p_status text)`
- `driver_job_eligibility(p_driver_id uuid, p_vehicle_id uuid DEFAULT NULL, p_leg_id uuid DEFAULT NULL)`

Driver App instalat apelează `driver_accept_job` cu `p_leg_id` și `p_driver_id`, plus `driver_update_job_status`. Contractul de semnătură este păstrat.

Riscuri de secvențiere, neverificate end-to-end:

- după migrare, acceptarea cere identitate autentificată; un apel fără `auth.uid()` este respins;
- `anon` pierde EXECUTE pe RPC-urile de job;
- Admin-ul deja deploy-uit trebuie să continue să citească Job Eligibility din motorul central;
- UI-ul RC Admin poate afișa Legal Compliance din TypeScript înainte de SQL, dar producția SQL rămâne 6F până la o migrare autorizată separat.

Migrarea nu trebuie aplicată în producție înainte de validarea pe mediu izolat și de testarea Driver App autentificat.

## Secvență de release revizuită

1. Păstrarea RC local și backup GitHub, numai după aprobarea owner-ului.
2. Validarea migrării SQL într-un PostgreSQL izolat sau staging.
3. Validarea identității RPC, autorizării și grant-urilor.
4. Testarea față de comportamentul Driver App instalat în prezent.
5. Review și aliniere coordonată Driver App.
6. Validare de regres între domenii.
7. Evaluare de readiness operațional.
8. Integrare în `main` aprobată de owner.
9. Migrare și deploy de producție autorizate separat.
10. Release coordonat al aplicației mobile și verificare post-release.

Producția SQL nu trebuie să preceadă validarea de compatibilitate.

## În afara acestui checkpoint

- Fără Phase 7.
- Fără modificări Academy.
- Fără push, merge, rebase sau pull.
- Fără SQL de producție.
- Fără deploy Render.
- Fără commit pentru scripturi de diagnostic, capturi cu date personale, artefacte generate sau lucru unrelated.
