# Phase 2B — plan de conectare a aplicației la fundația de date

**Status:** plan aprobat. Implementarea locală Phase 2B 2B.0–2B.8 este încheiată pe `2026-12-31-v1.22` și așteaptă review-ul owner-ului. Aceasta **nu** este aprobarea finală Phase 2B. Producția, VL NEW și Phase 2C rămân neautorizate.  
**Checkpoint Phase 2A aprobat:** `67080643de7cce24f77e25518ec4a929f73587a7` pe `2026-12-31-v1.22`.  
**Aprobare Phase 2A:** fundație tehnică locală de bază de date. Nu autorizează migrări de producție, deploy sau activare în producție.  
**Continuare:** `ACADEMY-PROJECT-STATUS.md`.

Acest document nu înlocuiește `docs/git-workflow.md`. Admin deține documentele partajate de guvernanță Git.

## 1. Scope Phase 2B deja aprobat

Roadmap-ul `10-implementation-roadmap.md` încă descrie un „Phase 2 — Admin catalog skeleton” dinainte de Phase 1B. Acel text este **depășit**. Phase 1B și 1B.1 au livrat deja catalogul Admin local, builder-ele și player-ul de preview.

Scope-ul curent, confirmat de owner prin această cerere, este:

> Pregătirea planului de implementare Phase 2B pentru conectarea aplicației Academy la fundația de date aprobată. Fără implementare Phase 2B. Fără extindere de scope.

După aprobarea owner-ului, acest plan a fost implementat local. Textul de mai jos păstrează baseline-ul de dinaintea implementării.

Phase 2A a aprobat local:

- cele 9 tabele `academy_*`
- SQL-ul propus din `proposed-sql/001-academy-foundation.sql`
- repository-ul Supabase dezactivat
- păstrarea `academy_learners`
- conversia learner-șofer fără rescrierea istoricului

Phase 2B, după aprobarea acestui plan, ar conecta aplicația locală la acea fundație. Nu include producție, VL NEW, Driver App, certificate, acreditare sau eligibility.

## 2. Baseline curent

| Element | Valoare |
|---|---|
| Worktree | `/Users/kkk/CascadeProjects/ADMIN-2026-v1.22` |
| Branch | `2026-12-31-v1.22` |
| Checkpoint aprobat | `6708064` |
| Runtime Academy | repository fixture / `.data/academy-local.json` |
| Repository Supabase | prezent, oprit; `NODE_ENV=production` îl ține oprit |
| Flag-uri | `ACADEMY_LOCAL_DEV`, `ACADEMY_SUPABASE_REPOSITORY`, `ACADEMY_MIGRATION_APPROVED` |
| Servicii Admin | `getAcademyRepository()` sincron, pe snapshot JSON |
| Identități live | `assertLiveAcademyIdentity()` cere UUID; fixture-urile locale rămân non-UUID |
| Player | preview Admin / `(academy-local)`; learner local `local-preview-chauffeur` |
| Enrolment live | absent |
| SQL Academy în `supabase/migrations/` | 0 |
| Migrare live | neaprobată, neexecutată |
| Producție | Academy oprită |

Repository-ul Supabase actual citește și scrie un snapshot întreg. `deleteMissing` și `reset` sunt interzise pe calea live. `write()` face upsert pe tabele, cu inserare doar pentru learneri noi. Această formă este un contract Phase 2A, nu încă persistenta de lucru Phase 2B.

## 3. Clasificarea cerințelor

| Cerință | Fază | Motiv |
|---|---|---|
| Repository și persistență | **Phase 2B** | Conectarea aplicației la fundația aprobată, local |
| Acces pe organizație | **Phase 2B** | Serverul alege `organization_id`; `service_role` nu izolează tenant-ul |
| Identitate șofer VL | **Phase 2B** | Enrolment nou pe `drivers.id` |
| Identitate learner | **Phase 2B** local, Admin | `academy_learners` este în fundația aprobată |
| Portal / plată learner extern | **fazǎ ulterioară** | Roadmap Phase 9; Stripe și portal amânate |
| Persistență curs și versiune | **Phase 2B** | Tabelele există în fundație |
| Module și lecții | **Phase 2B** | Tabelele există în fundație |
| Lifecycle enrolment | **Phase 2B** | `invited → active → completed / withdrawn / expired` |
| Persistență progres | **Phase 2B** | `academy_lesson_progress` |
| Înregistrări assessment și completion formale | **fazǎ ulterioară** | `future-deferred.sql`; template-urile 10–11 neaprobate |
| Completare lecție / knowledge check pe progres | **Phase 2B** | Folosește progresul existent, nu un examen formal |
| Progres istoric | **Phase 2B** | Citire și îngheț; fără rescriere |
| Recertificare | **Phase 2B** ca `cycle_number` nou | Job-ul anual și enforcement-ul rămân ulterioare |
| Management cursuri Admin | **Phase 2B** | Mută builder-ul local pe persistenta aprobată |
| Experiență de învățare chauffeur | **Phase 2B** doar preview Admin local | Player-ul Driver App este **fazǎ ulterioară** |
| Flag-uri locale | **Phase 2B** | Producția rămâne oprită |
| Stări loading / empty / error / permission | **Phase 2B** | Necesare pe citirile persistente |
| Testare bază de date locală | **Phase 2B** | PostgreSQL local; fără VL NEW |
| Migrare și recovery | **plan Phase 2B**; aplicare live **ulterioară** | Recovery-ul există; apply-ul cere aprobare separată |

## 4. Arhitectură propusă

Păstrează monolitul modular Admin. Nu crea repo, backend sau bază separate.

```text
Admin UI local
  -> /api/admin/academy/*
  -> requireAcademyAdmin()
  -> lib/academy services
  -> repository de comenzi, nu snapshot orb
  -> academy_* pe PostgreSQL local, după aprobare
```

Reguli:

1. Producția rămâne oprită prin `isAcademyLocalEnabled()`.
2. Fixture-ul JSON rămâne implicit până când flag-urile locale sunt pornite explicit.
3. Organizația vine din sesiunea Admin, nu din browser.
4. ID-urile fixture locale nu se copiază în UUID-uri live.
5. Scrierile live sunt comenzi înguste: curs, versiune, modul, lecție, enrolment, progres, audit.
6. Snapshot-ul `write()` din Phase 2A nu devine calea de lucru pentru istoric.
7. SQL-ul aprobat rămâne în `proposed-sql/` până la o aprobare de migrare. Phase 2B local poate folosi o bază PostgreSQL de unică folosință, nu VL NEW.
8. Driver App nu se modifică.

## 5. Subfaze exacte

Owner-ul a aprobat planul și a autorizat implementarea locală 2B.0–2B.8. Aprobarea finală Phase 2B rămâne a owner-ului după review.

### 2B.0 — înghețarea checkpoint-ului

- Păstrează `6708064` ca fundație Phase 2A.
- Nu rescrie SQL-ul aprobat decât dacă un defect de conectare o cere, cu review owner.

### 2B.1 — repository de comenzi și flag-uri

- Separă citirea/scrierea de comenzi de snapshot-ul JSON.
- Păstrează fixture-ul ca default.
- Extinde contractele de test.

### 2B.2 — acces pe organizație

- Leagă `requireAcademyAdmin()` de `organization_id` autorizat.
- Filtrează fiecare citire și scriere.
- Refuză UUID-urile altei organizații.

### 2B.3 — persistență catalog

- Cursuri, versiuni, module, lecții, media locală.
- Draft editabil; versiune publicată imuabilă.
- Snapshot local de versiune, fără publish de producție.

### 2B.4 — identități

- Șofer VL: `drivers.id`.
- Learner: `academy_learners.id` în Admin local.
- Conversie prin `academy_link_learner_to_driver()`.
- Fără portal extern.

### 2B.5 — enrolment și recertificare

- Enrolment pe versiunea publicată aleasă.
- Unicitate pe ciclu și pe traseu deschis.
- Recertificare = enrolment nou cu `cycle_number` nou.
- Istoricul rămâne pe enrolment-ul vechi.

### 2B.6 — progres și istoric

- Progres idempotent pe `(enrolment_id, lesson_id)`.
- Enrolment închis: progres înghețat.
- Preview chauffeur local citește progresul persistat.
- Knowledge check rămâne pe lecție, nu pe examen formal.

### 2B.7 — stări UI și izolare

- Loading, empty, error, permission pe ecranele Admin Academy.
- Flag-urile locale; producția 404 / not found.
- Fără date fixture în runtime de producție.

### 2B.8 — teste locale și recovery

- Reia suita PostgreSQL Phase 2A.
- Adaugă teste de repository și API pe baza locală.
- Exersează recovery înainte de istoric, pe baza de unică folosință.
- Nu aplica SQL pe VL NEW.

## 6. Fișiere așteptate

Implementarea, după aprobare, ar atinge în principal:

- `lib/academy/gate.ts`
- `lib/academy/http.ts`
- `lib/academy/identity.ts`
- `lib/academy/repository/types.ts`
- `lib/academy/repository/index.ts`
- `lib/academy/repository/supabase.ts`
- `lib/academy/repository/mapping.ts`
- `lib/academy/repository/memory.ts`
- `lib/academy/services/courses.ts`
- `lib/academy/services/lessons.ts`
- `lib/academy/services/player.ts`
- `lib/academy/services/overview.ts`
- `lib/academy/services/helpers.ts`
- `lib/academy/repository.contract.test.ts`
- `lib/academy/academy.test.ts`
- `app/api/admin/academy/**`
- `app/(admin)/academy/**`
- `app/(academy-local)/academy/learn/**`
- `docs/vantage-academy/ACADEMY-PROJECT-STATUS.md`
- `docs/vantage-academy/proposed-sql/run-local-postgres-tests.sh`

Fișiere noi probabile, numai după aprobare:

- `lib/academy/repository/commands.ts`
- `lib/academy/services/enrolments.ts`
- `lib/academy/services/progress.ts`
- `lib/academy/organisation.ts`
- teste noi `lib/academy/*.test.ts`

Nu se modifică în Phase 2B:

- `AGENTS.md`, `README.md`, `docs/git-workflow.md`, regula Cursor Git
- `app/(admin)/drivers/**`, compliance, eligibility, OCR, pricing
- Driver App
- `lib/supabase/database.types.ts`, până la o decizie separată
- `supabase/migrations/` până la aprobarea de migrare

## 7. Dependențe de bază de date

Phase 2B depinde de fundația Phase 2A:

1. `academy_media`
2. `academy_courses`
3. `academy_course_versions`
4. `academy_modules`
5. `academy_lessons`
6. `academy_learners`
7. `academy_enrolments`
8. `academy_lesson_progress`
9. `academy_audit`

Reutilizează, fără `ALTER`:

- `organizations`
- `organization_members`
- `drivers`

Depinde de funcțiile și trigger-ele aprobate, inclusiv `academy_link_learner_to_driver()`.

Nu depinde de tabelele din `future-deferred.sql`.

Pentru teste locale: stub-ul `001-academy-foundation-local-stub.sql` pe PostgreSQL de unică folosință. Schema live `drivers.deleted_at` nu se inventează în stub; citirile Academy nu cer `ALTER` pe `drivers`.

## 8. Cerințe de securitate

- `requireAcademyAdmin()` / `requireAdminAccess()` pe toate API-urile Academy.
- Organizația este aleasă de server.
- Clientul privilegiat rămâne server-side.
- RLS rămâne activ; `anon` și `authenticated` fără grant.
- `service_role` cere scoping server pe `organization_id`.
- Fără secrete în Git, log sau rapoarte.
- Fără PII de producție în fixture-uri.
- Producția nu expune rute, API, nav sau JSON local.
- Conversia și enrolment-ul respectă regulile SQL, inclusiv `service_role`.
- Media de producție așteaptă bucket privat; Phase 2B local poate folosi media locală existentă.
- Answer key-urile de lecție rămân pe server la evaluare.

## 9. Strategie de testare

- `npx tsc --noEmit`
- `npm run test:academy`
- teste de contract repository: org scope, UUID, fără delete/reset live
- teste API: 401 neautentificat, 404 când Academy este oprită
- suita PostgreSQL locală Phase 2A, neschimbată ca autoritate de integritate
- teste noi: enrolment, progres, recertificare, conversie, istoric
- verificare producție locală: `NODE_ENV=production` oprește Academy
- fără VL NEW, fără producție, fără Docker decât dacă owner-ul autorizează

Fiecare commit din secțiunea 13 trebuie să poată rula independent testele Academy existente plus testele adăugate de acel commit.

## 10. Criterii de acceptare

Phase 2B local este acceptabilă numai dacă:

1. Checkpoint-ul `6708064` rămâne în istoric.
2. Fixture-ul JSON rămâne default și izolat de producție.
3. Cu flag-uri locale, Admin citește și scrie catalogul pe baza locală.
4. Fiecare query este limitat la organizația autorizată.
5. Enrolment-ul nou de șofer folosește `drivers.id`.
6. Learner-ul convertit păstrează istoricul; enrolment-ul nou este pe șofer.
7. Progresul este idempotent și înghețat pe enrolment închis.
8. Recertificarea creează un ciclu nou, fără a rescrie progresul vechi.
9. Preview-ul chauffeur local folosește persistenta, nu doar memoria de request.
10. Stările loading, empty, error și permission sunt vizibile.
11. Producția rămâne oprită.
12. Nicio migrare VL NEW, niciun deploy, niciun Driver App.

## 11. Riscuri de integrare Admin

- Academy este în urmă față de `origin/main` cu commit-urile Phase 6F și documentele de guvernanță.
- Conflicte cunoscute: `AGENTS.md`, `README.md`, `docs/git-workflow.md`, regula Cursor, `22-implementation-tracking.md`.
- `package.json` se poate uni; Admin local a mai modificat `test:phase6`.
- `middleware.ts`, `lib/nav.ts` și layout-ul Admin sunt partajate.
- `database.types.ts` nu conține încă `academy_*`.
- Worktree-ul Admin este separat și nu se sincronizează din sesiunea Academy.
- Phase 2B nu trebuie să atingă eligibility, chiar dacă training-ul VL este obligatoriu ca direcție de business.

## 12. Excluderi explicite

- Implementarea Phase 2B înainte de aprobarea planului
- Migrări VL NEW sau producție
- Activare Academy în producție
- Deploy Render
- Merge în `main`
- Driver App
- Website / Customer App
- Portal learner extern, Stripe, Omni
- Template-urile 10–11, examene formale, certificate, acreditare, badge, passport
- Legătura completion → `driver_job_eligibility`
- Bucket privat de producție
- Regenerarea `database.types.ts`, până la decizie
- Rescrierea documentelor partajate de guvernanță Git
- Modificarea worktree-ului Admin / v1.23
- Docker, OCR, enforcement

## 13. Commit-uri mici, testabile independent

După aprobarea planului, nu acum:

1. `docs(academy): freeze Phase 2A checkpoint` — deja acoperit de status; fără cod
2. `feat(academy): add command repository contracts` — tipuri și teste, fixture default
3. `feat(academy): scope Academy access to organisation` — http + teste 401/org
4. `feat(academy): persist courses and versions locally` — catalog draft/publish local DB
5. `feat(academy): persist modules and lessons locally`
6. `feat(academy): persist driver and learner identities`
7. `feat(academy): persist enrolment lifecycle and recertification cycles`
8. `feat(academy): persist lesson progress and freeze history`
9. `feat(academy): serve local chauffeur preview from persisted progress`
10. `feat(academy): add Academy loading empty error permission states`
11. `test(academy): cover local database repository and recovery`

Fiecare commit păstrează producția oprită și nu copiază SQL-ul în `supabase/migrations/`.

## 14. Decizii owner aplicate la implementarea locală

1. Planul Phase 2B este aprobat pentru implementare locală 2B.0–2B.8.
2. Ținta de date: PostgreSQL local de unică folosință. Supabase local nu a fost disponibil. Niciun proiect hosted.
3. SQL-ul Phase 2A aprobat se aplică numai pe baza locală izolată. VL NEW rămâne interzis.
4. Admin local include secțiunea Learners pentru șoferi VL și learneri externi, plus conversia aprobată.
5. Fiecare enrolment rămâne pe versiunea originală. O versiune nouă nu mută enrolment-urile existente.
6. Recertificarea este un ciclu nou inițiat manual, o călătorie completă pe versiunea publicată curentă.
7. `requireAcademyAdmin()` rămâne granița Academy. Organizația este derivată pe server.
8. Contractele Academy sunt tipizate separat. `lib/supabase/database.types.ts` nu se regenerează în această fază.
9. Integrarea cu `origin/main` nu se face înaintea implementării locale.
10. Preview-ul chauffeur rămâne în Admin local. Driver App nu se modifică.

Checkpoint-ul Phase 2A rămâne `6708064`. Migrarea live rămâne neaprobată. Phase 2C nu este începută.
