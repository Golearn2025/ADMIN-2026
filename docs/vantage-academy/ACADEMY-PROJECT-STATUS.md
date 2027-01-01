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
| Worktree istoric | `/Users/kkk/CascadeProjects/ADMIN-2026-academy` @ `2026-12-31-v1.19` |
| Worktree Admin / Compliance / Eligibility | `/Users/kkk/CascadeProjects/ADMIN-2026` @ `2027-01-01-v1.23` |
| `origin/main` verificat la Phase 2A | `da808b81c13bab1fdb1fae8bbe6891e0a5098cc8` |
| Push / merge / deploy | neautorizate |

`v1.19` este istoric Phase 1A. Implementarea curentă este `v1.22`.

Fișiere partajate deja atinse de Academy față de `origin/main`: `lib/nav.ts`, `components/layout/sidebar.tsx`, `components/layout/mobile-nav.tsx`, `middleware.ts`, `package.json`. `v1.23` actualizează separat `AGENTS.md`, regula Cursor Git, `docs/git-workflow.md` și `README.md`. Revizuiește aceste fișiere înainte de orice integrare. Nu sincroniza alte worktree-uri din sesiunea Academy.

## Faze

| Fază | Status |
|---|---|
| Phase 0 / 0B | închise, documentație |
| Phase 1A / 1A.1 / 1A.2 | prototip istoric; Concept C acceptat vizual |
| Phase 1B | implementată local la `7a26635` |
| Phase 1B.1 | implementată local la `e622fa0`; Phase 2A a corectat enforcement-ul checklist pe server |
| Phase 2A | model DB minim, SQL propus, repository Supabase local dezactivat |
| Review SQL Phase 2A | owner a confirmat `academy_learners`; defectele de izolare, identitate și imutabilitate au fost corectate local |
| Phase 2A.1 | hardening SQL și validare locală PostgreSQL; Phase 2A rămâne neaprobată |
| Phase 2A.2 | continuitate learner-șofer, conflicte de conversie și progres pe enrolment închis; Phase 2A rămâne neaprobată |
| Review integritate final | `linked_driver_id` nu mai poate ocoli conversia; enrolmentul nou folosește `drivers.id` indiferent de status; Phase 2A rămâne neaprobată |
| Migrare live | neaprobată, neexecutată |
| Phase 2B | neautorizată |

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

Propunerea finalizată rămâne `proposed-sql/001-academy-foundation.sql`. Nu există un design concurent.

Tabele propuse, încă absente live:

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

- Runtime local: repository fixture / `.data/academy-local.json`
- Repository Supabase viitor: `lib/academy/repository/supabase.ts`
- Implicit dezactivat. Se poate porni numai cu `ACADEMY_SUPABASE_REPOSITORY=1` și `ACADEMY_MIGRATION_APPROVED=1`, și niciodată în producție
- Clientul privilegiat rămâne server-side
- ID-urile fixture locale nu sunt UUID și nu se copiază în tabelele live

## Supabase live, read-only, 1 ianuarie 2027

- Proiect: VL NEW `ruskhucrvjvuuzwlboqn`, `eu-west-1`, `ACTIVE_HEALTHY`
- Obiecte `academy_*`: 0
- Organizații: 9; șoferi: 141; membri organizație: 10
- Questionnaire: un rând `v1`, activ, publicat
- Migrări live: 338; ultima `20261229150000_phase4_national_insurance_v1`
- Nicio scriere, niciun secret, niciun PII citit

## Ce nu este autorizat

Migrări, scrieri Supabase, push, merge, deploy, Driver App, Website, Customer App, pricing, OCR, enforcement compliance/eligibility, notificări, publish de cursuri reale.

## Decizii owner rămase

1. Aplicarea primei migrări, întâi non-producție, apoi VL NEW.
2. Cine poate crea și publica local versus producție.
3. Dacă Driver App citește Academy în Phase 2 sau mai târziu.
4. Regenerarea `database.types.ts` după migrare.
5. Bucket privat Academy și URL-uri semnate.
6. Regulile de assessment final, certificat și acreditare.
7. Review autentificat Admin pe `http://127.0.0.1:3022/login`.
8. Phase 2B nu este autorizată.
9. Phase 2A.2 păstrează enrolmentul existent de learner după conversie. Un enrolment nou folosește `drivers.id` numai după închiderea traseului istoric.
