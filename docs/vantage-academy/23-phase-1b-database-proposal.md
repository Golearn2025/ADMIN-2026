# Phase 1B — model de bază de date propus

**Status:** propunere. Nicio migrare nu a fost executată. Niciun obiect live nu a fost creat sau modificat.

**Sursa structurii existente în Phase 1B:** fișierele din `supabase/migrations/` și documentația Academy.

**Actualizare Phase 1B.1:** schema live VL NEW a fost verificată read-only. Constatările sunt în `24-phase-1b1-live-schema-reconciliation.md`. SQL-ul propus pentru review este în `proposed-sql/`. Nicio migrare nu a fost executată.

**Regulă:** Academy nu scrie în `driver_job_eligibility`, compliance, OCR, MOT, pricing, payout sau booking.

## 1. Ce există deja

| Obiect | Rol | Academy |
|---|---|---|
| `organizations` | tenant | REUSE, FK `organization_id` |
| `organization_members` | staff Admin | REUSE, fără membership paralel |
| `drivers` | identitate operațională | REUSE, enrolment viitor pe `drivers.id` |
| `chauffeur_questionnaire_versions` | versiuni profil | REUSE. `v1` rămâne activ |
| `chauffeur_profiles` și sateliți | profil autodeclarat | REUSE. Nu se copiază în `academy_*` |
| `chauffeur_submissions` | istoric imuabil `v1` | REUSE. Nu se rescrie |
| `chauffeur_commercial_rates` | tarife cerute | REUSE. Nu determină payout |
| `chauffeur_profile_audit` | audit profil | REUSE ca model de audit |
| `admin_*` views | SSOT Admin | REUSE, neschimbate |

Tabelele `academy_*` **nu există**.

## 2. Ce se reutilizează

- Auth Admin: Supabase Auth + `requireAdminAccess()`.
- Identitate șofer: `drivers.id`.
- Profil profesional: `chauffeur_*`.
- Audit pattern: actor, acțiune, obiect, metadata fără PII inutil.
- Bani, dacă vor apărea: pence. Phase 1B nu stochează tarife VL.

## 3. Ce trebuie extins mai târziu

| Obiect | Extensie propusă | Când |
|---|---|---|
| `chauffeur_questionnaire_versions` | rând `v2` inactiv, după aprobare | după Phase 1B, nu acum |
| `lib/supabase/database.types.ts` | regenerare după migrări aprobate | task separat |
| Storage | bucket privat Academy + URL semnat | după aprobarea storage |

`v2` nu se activează în producție în Phase 1B.

## 4. Ce trebuie creat, după aprobarea migrării

Toate tabelele de mai jos sunt `public.academy_*`, RLS activ, fără grant `anon`. Scrierile trec prin server.

### 4.1 Catalog și versionare

**`academy_courses`**
- `id uuid pk`
- `organization_id uuid not null references organizations(id)`
- `code text not null`
- `status text not null check (status in ('draft','published','archived','superseded'))`
- `current_draft_version_id uuid`
- `current_published_version_id uuid`
- `created_at`, `updated_at`
- unique `(organization_id, code)`

**`academy_course_versions`**
- `id uuid pk`
- `course_id uuid not null references academy_courses(id) on delete restrict`
- `version_number integer not null check (version_number >= 1)`
- `status text not null check (status in ('draft','published','archived','superseded'))`
- metadate reproductibile: `title`, `description`, `cover_media_id`, `category`, `audience`, `estimated_duration_minutes`, `required`, `language`
- `content_hash text`
- `published_at timestamptz`
- unique `(course_id, version_number)`
- după `published`: imuabil

**`academy_modules`**
- `id uuid pk`
- `course_version_id uuid not null references academy_course_versions(id) on delete restrict`
- `title`, `summary`, `sort_order integer not null`
- unique `(course_version_id, sort_order)`

**`academy_lessons`**
- `id uuid pk`
- `module_id uuid not null references academy_modules(id) on delete restrict`
- `course_version_id uuid not null references academy_course_versions(id) on delete restrict`
- `template text not null`
- `title`, `minutes`, `icon`, `sort_order`
- `media_id uuid null references academy_media(id)`
- `content jsonb not null`
- unique `(module_id, sort_order)`

**`academy_learning_materials`**
- `id uuid pk`
- `lesson_id uuid not null references academy_lessons(id) on delete restrict`
- `media_id uuid references academy_media(id)`
- `kind text not null`
- retenție: cât versiunea publicată + obligația de reproducere istorică

### 4.2 Media

**`academy_media`**
- `id uuid pk`
- `organization_id uuid not null references organizations(id)`
- `storage_key text not null`
- `kind text not null check (kind in ('image','document','video'))`
- `alt text not null`
- `created_at`, `updated_at`
- fiecare lecție și copertă pointează la un `media_id` înlocuibil independent din Admin
- Phase 1B folosește referințe locale, nu bucket-urile publice de documente

### 4.3 Enrolment și progres

**`academy_enrolments`**
- `id uuid pk`
- `organization_id uuid not null references organizations(id)`
- `course_id uuid not null references academy_courses(id)`
- `course_version_id uuid not null references academy_course_versions(id)`
- `driver_id uuid null references drivers(id)`
- `learner_id uuid null` — amânat până la learneri externi
- `status text not null check (status in ('invited','active','completed','withdrawn','expired'))`
- unique parțial: un enrolment activ per `(driver_id, course_version_id)`
- check: exact unul dintre `driver_id` / `learner_id` după ce learnerii externi există; în release 1 `driver_id` este obligatoriu

**`academy_lesson_progress`**
- `id uuid pk`
- `enrolment_id uuid not null references academy_enrolments(id) on delete restrict`
- `lesson_id uuid not null references academy_lessons(id) on delete restrict`
- `status text not null check (status in ('not_started','in_progress','completed'))`
- `selected_answer_id text`
- `updated_at`
- unique `(enrolment_id, lesson_id)`
- progresul nu este dovadă de assessment

### 4.4 Întrebări, assessment, rezultate

**`academy_question_bank`**
- container org-scoped

**`academy_question_versions`**
- text, tip, opțiuni
- `answer_key` numai server-side, eventual schema `private`
- imuabil după folosirea într-un assessment publicat

**`academy_assessment_versions`**
- `course_version_id uuid not null references academy_course_versions(id)`
- `pass_mark_percent numeric null` — pragul rămâne decizie de business, nu constantă UI
- `max_attempts integer null`
- `status` draft/published/superseded

**`academy_assessment_questions`**
- snapshot `assessment_version_id` + `question_version_id` + `points`

**`academy_attempts`**
- `enrolment_id`, `assessment_version_id`
- `status started/submitted/scored/expired/void`
- păstrează versiunile

**`academy_submitted_answers`**
- `attempt_id`, `question_version_id`, `answer jsonb`
- imuabil după submit

**`academy_assessment_results`**
- `attempt_id unique`
- `score`, `passed`, `rules_snapshot jsonb`
- nu se recalculează cu reguli noi

### 4.5 Certificate

**`academy_certificates`**
- `id uuid pk`
- `driver_id uuid references drivers(id)`
- `course_version_id uuid not null references academy_course_versions(id)`
- `attempt_id uuid references academy_attempts(id)`
- `status issued/revoked`
- `verification_token_hash text not null`
- `issued_at`, `revoked_at`
- certificatul reproduce versiunea parcursă
- certificatul nu activează eligibility

### 4.6 Audit

**`academy_audit`**
- `id uuid pk`
- `organization_id uuid not null`
- `actor_user_id uuid`
- `action text not null`
- `object_type text not null`
- `object_id uuid not null`
- `metadata jsonb not null default '{}'`
- `created_at timestamptz not null default now()`
- fără PII inutil
- obligatoriu pentru publish, enroll, attempt, certificate issue/revoke

## 5. Ce se amână

- `academy_learners` până la learneri externi
- `academy_accreditations`, `academy_renewal_cycles`
- `academy_badge_rules`, `academy_badge_awards`
- `academy_passport_snapshots`
- `academy_entitlements`
- `academy_training_hour_events`
- bucket privat de producție
- activarea `v2` pe `chauffeur_questionnaire_versions`

## 6. Relații și FK

```text
organizations 1──* academy_courses 1──* academy_course_versions
academy_course_versions 1──* academy_modules 1──* academy_lessons
academy_lessons *──? academy_media
academy_course_versions 1──* academy_assessment_versions
academy_enrolments *──1 academy_course_versions
academy_enrolments *──1 drivers
academy_lesson_progress *──1 academy_enrolments
academy_attempts *──1 academy_enrolments
academy_certificates *──1 academy_course_versions
```

- `ON DELETE RESTRICT` pe versiuni publicate și pe istoric.
- Nu se șterg versiuni publicate.
- Academy nu adaugă FK către eligibility, bookings sau pricing.

## 7. Constrângeri și indecși

- unique curs: `(organization_id, code)`
- unique versiune: `(course_id, version_number)`
- unique progres: `(enrolment_id, lesson_id)`
- index `(organization_id, status)` pe cursuri și enrolment
- index `(course_version_id, sort_order)` pe module și lecții
- index `(driver_id, status)` pe enrolment
- check status pe fiecare lifecycle
- `content_hash` obligatoriu la publish

## 8. RLS și permisiuni

- RLS ON pe toate `academy_*`
- fără policy `anon`
- staff: acces prin API `requireAdminAccess()`, nu prin service role în client
- șofer: doar propriul enrolment, progres și certificat, după ce API-ul Driver există
- answer keys: server-only
- media: bucket privat, nu `driver-documents` / `vehicle-documents` / `driver-profile-photos`

Phase 1B nu creează policy-uri live. Până la aprobare, datele locale stau în `.data/academy-local.json`.

## 9. Versionare

- Draft editabil.
- Publish creează snapshot imuabil + hash.
- Schimbarea unei lecții publicate = versiune nouă de curs.
- Attempt și certificat păstrează `course_version_id`.
- Learnerul în progress rămâne pe versiunea de enrolment, până la o decizie separată.

## 10. Ordinea migrării propuse

1. `academy_media`
2. `academy_courses`
3. `academy_course_versions` + FK-uri current_* pe courses
4. `academy_modules`
5. `academy_lessons`
6. `academy_learning_materials`
7. `academy_enrolments`
8. `academy_lesson_progress`
9. `academy_question_bank`, `academy_question_versions`
10. `academy_assessment_versions`, `academy_assessment_questions`
11. `academy_attempts`, `academy_submitted_answers`, `academy_assessment_results`
12. `academy_certificates`
13. `academy_audit`
14. RLS, revoke `anon`, grant `service_role` / politici authenticated prin server
15. abia apoi, separat, rândul inactiv `v2` pe chestionar, dacă owner aprobă

Nicio migrare din această listă nu se aplică în Phase 1B.

## 11. Rollback

- Fiecare migrare viitoare are fișier `rollback/` care șterge doar obiectele Academy create de ea.
- Rollback-ul nu atinge `chauffeur_*`, `drivers`, eligibility sau pricing.
- Dacă există attempt-uri sau certificate, rollback-ul de drop este interzis; se folosește disable + arhivare.

## 12. Strategie de test

- teste unitare pe lifecycle, hash, imutabilitate, progres, feedback
- teste de contract TypeScript partajat
- teste RLS după ce migrarea este aprobată, pe un proiect non-producție
- fără teste care scriu în producție
- regresia `test:driver-profile` rămâne obligatorie, pentru că V1 nu se modifică

## 13. Ce rulează acum

Phase 1B folosește repository local și fixture-uri. Integrarea DB așteaptă aprobarea owner-ului.
