# Vantage Academy — Database blueprint (conceptual)

**Phase 0B nu creează SQL, migrări sau obiecte DB.**  
Tot ce urmează este inventar conceptual.

## Evaluare schemă

Arhitectura actuală Supabase expune `public` către PostgREST. Tabelele `chauffeur_*` sunt în `public`, cu RLS activ, fără policies, grant doar `service_role`. Schema `private` există în VL NEW.

| Variantă | Avantaj | Risc | Recomandare |
|---|---|---|---|
| `public.academy_*` | Același pattern ca `chauffeur_*`; tooling Admin deja pe `public` | Trebuie RLS + fără grant `anon` | **Recomandat pentru primul release** |
| Schemă `academy` dedicată | Separare clară | Trebuie expusă explicit în API; risc de drift | Doar dacă owner cere izolare PostgREST |
| Schema `private` | Potrivită pentru secrete, tokeni, answer keys | Admin/Driver nu citesc `private` direct | Pentru materiale sensibile / verification secrets, prin server |

**Propunere:** tabele operaționale `public.academy_*`; secrete de verificare și answer keys doar server-side, eventual `private`.

## Mermaid — model conceptual

```mermaid
erDiagram
  AUTH_USERS ||--o| DRIVERS : "poate_fi"
  AUTH_USERS ||--o| ACADEMY_LEARNERS : "viitor"
  ORGANIZATIONS ||--o{ DRIVERS : owns
  ORGANIZATIONS ||--o{ ACADEMY_LEARNERS : "viitor"
  ORGANIZATIONS ||--o{ ACADEMY_COURSES : owns
  DRIVERS ||--o| CHAUFFEUR_PROFILES : "profil_profesional"
  DRIVERS ||--o{ VEHICLES : drives
  DRIVERS ||--o{ BOOKING_LEGS : assigned
  DRIVERS ||--o{ BOOKING_RATINGS : rated
  DRIVERS ||--o{ DRIVER_LOCATION_HISTORY : gps
  DRIVERS ||--o{ ACADEMY_ENROLMENTS : "optional"
  ACADEMY_LEARNERS ||--o{ ACADEMY_ENROLMENTS : "viitor"
  ACADEMY_COURSES ||--o{ ACADEMY_COURSE_VERSIONS : versions
  ACADEMY_COURSE_VERSIONS ||--o{ ACADEMY_MODULES : contains
  ACADEMY_MODULES ||--o{ ACADEMY_LESSONS : contains
  ACADEMY_LESSONS ||--o{ ACADEMY_LEARNING_MATERIALS : contains
  ACADEMY_COURSE_VERSIONS ||--o{ ACADEMY_ASSESSMENT_VERSIONS : exam
  ACADEMY_QUESTION_BANK ||--o{ ACADEMY_QUESTION_VERSIONS : versions
  ACADEMY_ASSESSMENT_VERSIONS ||--o{ ACADEMY_ASSESSMENT_QUESTIONS : uses
  ACADEMY_QUESTION_VERSIONS ||--o{ ACADEMY_ASSESSMENT_QUESTIONS : snapshot
  ACADEMY_ENROLMENTS ||--o{ ACADEMY_LESSON_PROGRESS : tracks
  ACADEMY_ENROLMENTS ||--o{ ACADEMY_ATTEMPTS : attempts
  ACADEMY_ATTEMPTS ||--o{ ACADEMY_SUBMITTED_ANSWERS : answers
  ACADEMY_ATTEMPTS ||--o| ACADEMY_ASSESSMENT_RESULTS : result
  ACADEMY_ASSESSMENT_RESULTS ||--o| ACADEMY_CERTIFICATES : "completion"
  DRIVERS ||--o{ ACADEMY_ACCREDITATIONS : "daca_aprobat"
  ACADEMY_ACCREDITATIONS ||--o{ ACADEMY_RENEWAL_CYCLES : annual
  ACADEMY_BADGE_RULES ||--o{ ACADEMY_BADGE_AWARDS : issues
  DRIVERS ||--o{ ACADEMY_BADGE_AWARDS : earns
  ACADEMY_CERTIFICATES }o--|| ACADEMY_COURSE_VERSIONS : reproduces
```

`ACADEMY_*` nu există. `CHAUFFEUR_PROFILES`, `DRIVERS`, `BOOKING_*` există.

## Inventar entități

Pentru fiecare entitate: scop, echivalent, owner, identitate, atribute, relații, FK, versionare, audit, acces, retenție, lifecycle, unicitate, clasificare.

### Identitate și organizație

**`drivers`** — REUSE EXISTING  
Persoană operațională VL. Owner: Fleet/onboarding. PK `id`. FK `organization_id`. Academy leagă enrolment de `drivers.id`. Nu se clonează.

**`organizations`** — REUSE EXISTING  
Tenant. Academy rămâne org-scoped.

**`organization_members`** — REUSE EXISTING  
Staff Admin. Academy nu creează membership paralel.

**`academy_learners`** — CREATE NEW, DEFER până la learneri externi  
Persoană care învață fără a fi driver. PK propriu. FK opțional `auth_user_id`. Unicitate email per org. Nu creează `drivers`. BUSINESS DECISION pentru primul release: amânat.

**`customers`** — REUSE EXISTING  
Nu este learner Academy.

### Profil profesional și comercial

**`chauffeur_profiles` și sateliți `chauffeur_*`** — REUSE EXISTING  
Profil profesional, draft, submissions, rates cerute, scoruri. Academy nu creează profil duplicat. Istoricul versiunilor `v1` se păstrează.

**`chauffeur_commercial_rates`** — REUSE EXISTING  
Tarife cerute. Nu este rate card VL.

**`pricing_vehicle_rates`, `payout_escalation_tiers`, `internal_leg_financials`** — REUSE EXISTING  
Customer price, factori payout, payout efectiv. Academy nu le extinde.

**`academy_commercial_exceptions`** — BUSINESS DECISION REQUIRED  
Excepții individuale de remunerare. Nu există. Nu se creează din Q17.

**`academy_contract_rate_cards`** — BUSINESS DECISION REQUIRED  
Acord contractual acceptat. Distinct de requested rates și de booking payout.

### Training

**`academy_courses`** — CREATE NEW  
Curs logic. Owner: Academy. PK `id`. `organization_id`, `code`, `status` draft/published/retired. Unicitate `(organization_id, code)`.

**`academy_course_versions`** — CREATE NEW  
Snapshot publicat. `course_id`, `version_number`, `published_at`, `content_hash`. Imuabil după publish. Unicitate `(course_id, version_number)`.

**`academy_modules`** — CREATE NEW  
Aparține unei `course_version_id`. Ordine. Nu se mută între versiuni publicate.

**`academy_lessons`** — CREATE NEW  
Aparține unui modul versionat. Tip: text/video/document.

**`academy_learning_materials`** — CREATE NEW  
Fișier sau URL. Storage privat. Retenție: cât versiunea + obligația de reproducere istorică.

**`academy_enrolments`** — CREATE NEW  
Înscriere la o versiune. `driver_id` în release 1; `learner_id` ulterior. Status: invited/active/completed/withdrawn/expired. Unicitate: un enrolment activ per driver+course_version. FK `drivers.id` nullable doar când există learner extern.

**`academy_lesson_progress`** — CREATE NEW  
Progres pe lecție. Unicitate `(enrolment_id, lesson_id)`. Nu este dovadă de assessment.

### Assessment

**`academy_question_bank`** — CREATE NEW  
Container de întrebări, org-scoped.

**`academy_question_versions`** — CREATE NEW  
Text, tip, opțiuni, cheie server-side. Imuabil după folosire în assessment publicat.

**`academy_assessment_versions`** — CREATE NEW  
Examen legat de `course_version_id`. Reguli de trecere stocate aici, nu în UI. Pragul nu este hardcodat; BUSINESS DECISION.

**`academy_assessment_questions`** — CREATE NEW  
Legătură assessment version → question version, cu punctaj. Snapshot.

**`academy_attempts`** — CREATE NEW  
Încercare. Status started/submitted/expired/void. Păstrează versiunile.

**`academy_submitted_answers`** — CREATE NEW  
Răspuns pe attempt. Acces: titular + staff autorizat.

**`academy_assessment_results`** — CREATE NEW  
Rezultat calculat server-side. Nu se recalculează retroactiv cu reguli noi.

### Certification, accreditation, renewal

**`academy_certificates`** — CREATE NEW  
Completion certificate. `driver_id`/`learner_id`, `course_version_id`, `attempt_id`, `issued_at`, `verification_token_hash`. Istoric; nu se rescrie. Status issued/revoked. Distinct de subscription.

**`academy_accreditations`** — CREATE NEW, BUSINESS DECISION REQUIRED  
Status operațional curent de acreditare Academy. Poate expira. Distinct de certificat. Nu scrie `driver_job_eligibility` fără decizie separată.

**`academy_renewal_cycles`** — CREATE NEW  
Ciclu anual. Legat de accreditation sau de requirement de recertificare. Separat de years of service.

### Passport și badges

**`academy_badge_rules`** — CREATE NEW  
Criterii versionate. Imuabile după activare; corecție = versiune nouă sau award correction.

**`academy_badge_awards`** — CREATE NEW  
Emitere istorică. `rule_version_id`, `awarded_at`, `revoked_at`, motiv. Unicitate pe regulă+subiect+perioadă, după design.

**`academy_passport_snapshots`** — CREATE NEW, DEFER  
Read-model agregat. Nu este SSOT pentru bookings sau training.

**`academy_training_hour_events`** — CREATE NEW  
Ore de training Academy, din progres/completion. Nu din booking duration.

### Audit și entitlement

**`academy_audit`** — CREATE NEW  
Actor, acțiune, obiect, metadata fără PII inutil.

**`academy_entitlements`** — CREATE NEW, DEFER  
Drept de acces la curs plătit. Nu emite certificat. Șoferii VL: entitlement gratuit implicit, fără Stripe în release 1.

**`customer_memberships` / `subscriptions`** — REUSE EXISTING  
Nu se refolosesc ca certificate Academy.

### Metrici sursă (passport citește, nu deține)

| Sursă | Clasificare | Folosire passport |
|---|---|---|
| `booking_legs` | REUSE EXISTING | Curse finalizate, timestamps; nu driving time verificat |
| `booking_ratings` | REUSE EXISTING | Agregat rating; fără comentariu public |
| `drivers.rating_average`, `rating_count` | REUSE EXISTING | Agregat deja recalculat |
| `driver_location_history` | REUSE EXISTING | Mileage doar după regulă aprobată |
| `booking_leg_wait_events` | REUSE EXISTING | Waiting, dacă evenimentele sunt complete |
| `drivers.created_at` / primul assignment | REUSE EXISTING | Years of service — formulă = decizie |
| `chauffeur_submissions` | REUSE EXISTING | Profil autodeclarat, nu verified experience |

## FK strategy

- Academy → `organizations.id`, `drivers.id`.
- Versiuni copil → părinte versionat, `ON DELETE` restrict.
- Nu se șterg versiuni publicate.
- Learner extern nu primește FK obligatoriu către `drivers`.

## Access

- Staff Admin: prin API `requireAdminAccess`.
- Driver: doar propriul enrolment/progress/certificate.
- Public: doar verificare certificat cu token, fără PII.
- Fără acces client cu service role.

## Ce nu se face

- Nu se alterează `driver_job_eligibility`.
- Nu se copiază `chauffeur_*` în `academy_*`.
- Nu se stochează tarife VL în Academy.
