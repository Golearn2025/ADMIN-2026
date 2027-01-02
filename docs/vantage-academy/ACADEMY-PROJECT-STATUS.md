# Vantage Academy — status de continuare

**Citește acest fișier și verifică Git înainte de orice reluare.**

## Programul Foundation (ianuarie 2027)

Implementat pe `2026-12-31-v1.22`: import/export, 92 de lecții + examen + certificat, 132 de întrebări, simulare examen, certificat eșantion, preview complet și ecran de review. Detalii în `foundation-programme.md`. Pachetul așteaptă importul de către owner. Migrarea etapei 1 `proposed-sql/005-academy-content-import*.sql` este validată într-o tranzacție anulată și rămâne neaplicată; până la aplicare importul pe VL NEW este oprit. Secțiunile de mai jos descriu etape anterioare.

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
| Checkpoint local Phase 2B păstrat | `2a6e7875af5d43fc4283057940011e72d81a7056` |
| Worktree istoric | `/Users/kkk/CascadeProjects/ADMIN-2026-academy` @ `2026-12-31-v1.19` |
| Worktree Admin / Compliance / Eligibility | `/Users/kkk/CascadeProjects/ADMIN-2026` @ `2027-01-01-v1.23` |
| Merge / deploy / Phase 2C | neautorizate |

`v1.19` este istoric Phase 1A. Implementarea curentă este `v1.22`.  
Checkpoint-urile `6708064`, `8482772`, `8b8d478` și `2a6e787` se păstrează în istoric.

## Faze

| Fază | Status |
|---|---|
| Phase 0 / 0B | închise, documentație |
| Phase 1A / 1A.1 / 1A.2 | prototip istoric; Concept C acceptat vizual |
| Phase 1B | implementată local la `7a26635` |
| Phase 1B.1 | implementată local la `e622fa0`; Phase 2A a corectat enforcement-ul checklist pe server |
| Phase 2A | **aprobată** ca fundație tehnică de bază de date la `6708064` |
| Migrare Academy foundation | **deja aplicată** pe VL NEW ca `20270101132426` / `academy_foundation_phase_2a_3`. Nu se reexecută. |
| Phase 2B | plan aprobat; implementare locală păstrată; integrare VL NEW în curs de review owner. **Nu este aprobarea finală Phase 2B** |

## Decizie owner curentă

Owner-ul a oprit infrastructura locală Academy și a autorizat conectarea aplicației Academy la baza VL NEW existentă.

- Proiect: `ruskhucrvjvuuzwlboqn`
- Migrarea foundation **nu** se aplică din nou
- Academy pentru șoferi și learneri externi rămâne inactivă
- `NODE_ENV=production` păstrează rutele Academy închise până la o activare separată

## Repository

- Dezvoltarea Academy normală folosește repository-ul de comenzi hosted: `lib/academy/repository/supabase-commands.ts`
- Credențialele rămân cele existente Admin, server-side: `NEXT_PUBLIC_SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY`
- Host-ul acceptat este numai `ruskhucrvjvuuzwlboqn.supabase.co`
- `requireAcademyAdmin()` rămâne obligatoriu; organizația vine din sesiunea Admin
- Persistenta rămâne pe comenzi. Nu există scriere distructivă whole-snapshot
- Repository-ul snapshot istoric rămâne oprit
- PostgreSQL local rămâne numai pentru testele istorice, când `ACADEMY_LOCAL_DATABASE=1`
- `pg` și `@types/pg` rămân pentru acele teste
- Un eșec de scriere hosted nu cade pe fixture

## VL NEW, citire read-only

Verificat la 1 ianuarie 2027, fără reaplicarea migrării:

- 9 tabele Academy, toate cu RLS
- 14 funcții Academy
- 20 trigger-e active
- 9 politici RLS
- `anon` și `authenticated` fără grant-uri pe tabelele Academy
- `service_role` are SELECT confirmat
- 0 înregistrări în cele 9 tabele Academy
- `organizations`, `organization_members` și `drivers` există, cu RLS
- Istoricul repository include `supabase/migrations/20270101132426_academy_foundation_phase_2a_3.sql` ca reconciliere, cu interdicție de reexecutare

## Phase 2B

Planul aprobat este `27-phase-2b-implementation-plan.md`.  
Implementarea locală 2B.0–2B.8 rămâne în istoric la `2a6e787`.  
Integrarea VL NEW nu pretinde aprobarea finală Phase 2B. Phase 2C nu este începută.

Scrierile de curs, learner, enrolment sau progres pe producție nu au fost rulate. Tabelele Academy erau goale la verificare.

## Ce nu este autorizat

Reaplicarea foundation, Phase 6F, scrieri sintetice pe producție, conversia sau enrolment-ul șoferilor existenți, merge în `main`, deploy Render, Driver App, Website, Customer App, pricing, OCR, enforcement, Phase 2C, Admin v1.23.

## Decizii owner rămase

1. Review autentificat Admin pe Academy după login VL NEW.
2. Review-ul owner pentru Phase 2B. Aprobarea finală Phase 2B nu este pretinsă.
3. Cine poate crea și publica în Academy Admin versus activarea pentru șoferi.
4. Dacă Driver App citește Academy în Phase 2 sau mai târziu.
5. Regenerarea `database.types.ts` după review.
6. Bucket privat Academy și URL-uri semnate.
7. Regulile de assessment final, certificat și acreditare.
8. Orice migrare de schemă suplimentară cere aprobare separată.
