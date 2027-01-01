# Vantage Academy — status de continuare

**Citește acest fișier și verifică Git înainte de orice reluare.**

## Cum se reia

1. Lucrează numai în `/Users/kkk/CascadeProjects/ADMIN-2026-v1.22`.
2. Confirmă branch-ul `2026-12-31-v1.22` și HEAD-ul curent.
3. Confirmă `git status`, `origin/main` și worktree-urile active.
4. Nu folosi worktree-ul istoric `ADMIN-2026-academy` pe `2026-12-31-v1.19`.
5. Nu modifica `/Users/kkk/CascadeProjects/ADMIN-2026` și nu atinge fotografiile fleet-candidate.
6. Nu crea un branch nou pentru o fază nouă. Folosește commit-uri descriptive pe branch-ul asignat, când commit-ul este autorizat.

## Git curent

| Element | Valoare |
|---|---|
| Worktree Academy | `/Users/kkk/CascadeProjects/ADMIN-2026-v1.22` |
| Branch Academy | `2026-12-31-v1.22` |
| Checkpoint Phase 2A aprobat | `67080643de7cce24f77e25518ec4a929f73587a7` |
| Worktree istoric | `/Users/kkk/CascadeProjects/ADMIN-2026-academy` @ `2026-12-31-v1.19` |
| Worktree Admin / Compliance / Eligibility | `/Users/kkk/CascadeProjects/ADMIN-2026` @ `2027-01-01-v1.23` |
| `origin/main` verificat la backup | `674b60ae3302deca14aeece68a38c23311603238` |
| Backup remote Academy | `origin/2026-12-31-v1.22` |
| Merge / deploy / migrare live | neautorizate |

`v1.19` este istoric Phase 1A. Implementarea curentă este `v1.22`.  
Checkpoint-ul Phase 2A `6708064` se păstrează în istoric.

Fișiere partajate deja atinse de Academy față de baza `da808b8`: `lib/nav.ts`, `components/layout/sidebar.tsx`, `components/layout/mobile-nav.tsx`, `middleware.ts`, `package.json`. `origin/main` a actualizat separat `AGENTS.md`, regula Cursor Git, `docs/git-workflow.md`, `README.md` și `docs/vantage-lane-master-business-rules/22-implementation-tracking.md`. Revizuiește aceste fișiere înainte de orice integrare. Nu sincroniza alte worktree-uri din sesiunea Academy. Documentele partajate de guvernanță Git aparțin Admin.

## Faze

| Fază | Status |
|---|---|
| Phase 0 / 0B | închise, documentație |
| Phase 1A / 1A.1 / 1A.2 | prototip istoric; Concept C acceptat vizual |
| Phase 1B | implementată local la `7a26635` |
| Phase 1B.1 | implementată local la `e622fa0`; Phase 2A a corectat enforcement-ul checklist pe server |
| Phase 2A | **aprobată** ca fundație tehnică locală de bază de date la `6708064` |
| Review SQL Phase 2A | owner a confirmat `academy_learners`; izolarea, identitatea și imutabilitatea au fost corectate local |
| Phase 2A.1 | hardening SQL și validare locală PostgreSQL |
| Phase 2A.2 | continuitate learner-șofer, conflicte de conversie și progres pe enrolment închis |
| Review integritate final | `linked_driver_id` nu mai poate ocoli conversia; enrolmentul nou folosește `drivers.id` indiferent de status |
| Migrare live | neaprobată, neexecutată |
| Phase 2B | plan aprobat; implementare locală 2B.0–2B.8 încheiată, **așteaptă review owner**. Nu este aprobarea finală Phase 2B |

Aprobarea Phase 2A nu autorizează migrări de producție, deploy sau activare Academy în producție.

## Phase 1B.1 verificat

Funcționalitate confirmată prin fișiere și teste, nu prin review autentificat Admin:

- course builder local: creare, editare, duplicare, module, lecții, reordonare, snapshot
- lesson builder structurat pentru template-urile 01–09
- preview șofer local, feedback, retry, progres idempotent
- checklist: UI și server cer itemii obligatorii
- persistenta locală JSON și izolarea de producție
- API Academy: `requireAcademyAdmin()`; neautentificat = 401; HTML = redirect `/login`
- template-urile 10–11 rămân neimplementate

Review-ul vizual Admin autentificat rămâne al owner-ului. Nu se ocolește autentificarea.

## Model de date Phase 2A

Fundația aprobată rămâne `proposed-sql/001-academy-foundation.sql`. Nu există un design concurent.

Tabele, încă absente live:

1. `academy_media`
2. `academy_courses`
3. `academy_course_versions`
4. `academy_modules`
5. `academy_lessons`
6. `academy_learners`
7. `academy_enrolments`
8. `academy_lesson_progress`
9. `academy_audit`

Reutilizează `organizations`, `organization_members`, `drivers`. Șoferii VL se înscriu pe `drivers.id`. `academy_learners` rămâne în fundație. Un learner care devine șofer VL păstrează `academy_learners.id` prin `linked_driver_id`; istoricul de enrolment nu se rescrie.

Versiunile publicate rămân reproductibile și imuabile. Completarea unui curs este distinctă de acreditare, certificat formal și eligibility.

Copia completă pentru review owner: `proposed-sql/PHASE-2A-COMPLETE-REVIEW.sql`.

## Repository

- Runtime local implicit: repository fixture / `.data/academy-local.json`
- Persistenta de bază de date este locală și explicită: `ACADEMY_LOCAL_DATABASE=1` plus `ACADEMY_DATABASE_URL` pe localhost
- Repository-ul PostgreSQL de comenzi: `lib/academy/repository/postgres.ts`
- Repository-ul Supabase istoric rămâne oprit. Flag-urile `ACADEMY_SUPABASE_REPOSITORY` și `ACADEMY_MIGRATION_APPROVED` nu deschid clientul Admin
- Persistenta Academy nu folosește `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` sau `createAdminClient()`
- Clientul privilegiat rămâne server-side
- ID-urile fixture locale nu sunt UUID și nu se copiază în tabelele live
- Un eșec de scriere pe baza locală nu cade automat pe fixture

## Phase 2B

Planul aprobat este `27-phase-2b-implementation-plan.md`.  
Implementarea locală 2B.0–2B.8 este încheiată pe branch-ul `2026-12-31-v1.22` și așteaptă review-ul owner-ului.  
Aceasta nu este aprobarea finală Phase 2B. Phase 2C nu este începută.

Cele 24 de scenarii de acceptare, pe date sintetice:

| # | Scenariu | Etichetă |
|---|---|---|
| 1 | Create a course in Admin | PASSED BY EXECUTION pe serviciul local; UI Admin autentificat BLOCKED |
| 2 | Create modules and lessons | PASSED BY EXECUTION |
| 3 | Publish the initial course version | PASSED BY EXECUTION |
| 4 | Create an external learner | PASSED BY EXECUTION |
| 5 | Assign that learner to the published course | PASSED BY EXECUTION |
| 6 | Start the course and complete several lessons | PASSED BY EXECUTION |
| 7 | Refresh the browser and restart the local application | restart aplicație PASSED BY EXECUTION; refresh browser autentificat BLOCKED |
| 8 | Confirm all saved progress remains available | PASSED BY EXECUTION |
| 9 | Publish a newer course version | PASSED BY EXECUTION |
| 10 | Confirm the existing learner remains on the original version | PASSED BY EXECUTION |
| 11 | Confirm a new learner receives the new published version | PASSED BY EXECUTION |
| 12 | Convert the original learner into a linked Vantage Lane driver | PASSED BY EXECUTION |
| 13 | Confirm existing progress is preserved | PASSED BY EXECUTION |
| 14 | Continue and complete the original enrolment | PASSED BY EXECUTION |
| 15 | Confirm completed progress cannot be rewritten | PASSED BY EXECUTION |
| 16 | Start a new recertification cycle | PASSED BY EXECUTION |
| 17 | Confirm previous completion history remains intact | PASSED BY EXECUTION |
| 18 | Confirm the new cycle starts with fresh progress | PASSED BY EXECUTION |
| 19 | Confirm cross-organization access is rejected | PASSED BY EXECUTION |
| 20 | Confirm unauthorized API access is rejected | PASSED BY EXECUTION |
| 21 | Confirm simultaneous requests cannot duplicate enrolments | PASSED BY EXECUTION |
| 22 | Confirm failed database writes do not create false success | PASSED BY EXECUTION |
| 23 | Confirm content preview does not award learner credit | PASSED BY EXECUTION |
| 24 | Confirm production Academy remains disabled | PASSED BY EXECUTION |

UI-ul Academy autentificat rămâne BLOCKED: `.env.local` local pointează login-ul Admin către hostul VL NEW `ruskhucrvjvuuzwlboqn.supabase.co`. Autentificarea nu a fost ocolită. Rutele reale `/academy*` au fost deschise neautentificat la 1440, 390 și 375 și au redirecționat la `/login`. La 375px, ecranul partajat de login taie textul din dreapta. Login-ul partajat nu a fost redesenat.

`package.json` și `package-lock.json` au fost modificate pentru `pg` / `@types/pg` și pentru testele Academy locale, inclusiv `acceptance-2b.test.ts`. Fără `pg`, repository-ul PostgreSQL local nu poate rula.

Recovery după istoric educațional: verificare nedistructivă PASSED BY EXECUTION pe `academy_2b_history`. Rollback-ul distructiv după istoric rămâne NOT TESTED, pentru că procedura aprobată îl interzice. Supabase local: NOT TESTED, Docker oprit.

Ce există local:

- catalog, versiuni, module, lecții și referințe media pe PostgreSQL de unică folosință
- Learners Admin: șoferi VL pe identitatea existentă, learneri externi, conversie learner-șofer
- enrolment pinuit pe versiunea originală; recertificare manuală ca ciclu nou
- preview fără credit; simulare locală numai pentru learner-ul sintetic desemnat
- producția rămâne oprită prin `NODE_ENV=production`

Corecție locală documentată: `proposed-sql/002-phase-2b-local-stub-display.sql` adaugă coloane de afișare numai pe stub-ul local `drivers`. SQL-ul aprobat `001-academy-foundation.sql` rămâne neschimbat. Nu s-a făcut `ALTER` pe tabelele live.

## Supabase live

Ultima citire read-only documentată rămâne 1 ianuarie 2027. Această actualizare de status nu a accesat VL NEW.

- Obiecte `academy_*`: 0 la acea citire
- Nicio scriere, niciun secret, niciun PII

## Ce nu este autorizat

Migrări live, scrieri Supabase, merge în `main`, deploy, activare producție, Driver App, Website, Customer App, pricing, OCR, enforcement compliance/eligibility, notificări, publish de cursuri reale, Phase 2C.

## Decizii owner rămase

1. Aplicarea primei migrări, întâi non-producție, apoi VL NEW.
2. Cine poate crea și publica local versus producție.
3. Dacă Driver App citește Academy în Phase 2 sau mai târziu.
4. Regenerarea `database.types.ts` după migrare.
5. Bucket privat Academy și URL-uri semnate.
6. Regulile de assessment final, certificat și acreditare.
7. Review autentificat Admin pe `http://127.0.0.1:3022/login`.
8. Review-ul owner pentru implementarea locală Phase 2B. Aprobarea finală Phase 2B nu este pretinsă.
9. Phase 2A.2 păstrează enrolmentul existent de learner după conversie. Un enrolment nou folosește `drivers.id`. Un enrolment nou de learner după conversie este respins, indiferent de status.
10. Integrarea locală Supabase rămâne netestată cât timp Docker este indisponibil.
