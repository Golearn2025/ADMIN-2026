# Phase 2 — pregătire bază de date

**Status:** Phase 2A a finalizat local modelul minim, SQL-ul propus și repository-ul viitor, dezactivat. Nicio migrare nu a fost aplicată. Continuarea: `ACADEMY-PROJECT-STATUS.md`.

## 1. Fundația minimă propusă

Fișier: `docs/vantage-academy/proposed-sql/001-academy-foundation.sql`

Entități noi propuse:

1. `academy_media`
2. `academy_courses`
3. `academy_course_versions`
4. `academy_modules`
5. `academy_lessons`
6. `academy_learners`
7. `academy_enrolments`
8. `academy_lesson_progress`
9. `academy_audit`

Funcție și trigger-e de imutabilitate pentru versiunile publicate.

Nu se creează câte un tabel pentru fiecare template vizual. Conținutul lecției rămâne `jsonb` structurat.

## 2. Entități existente reutilizate

- `organizations`
- `organization_members`
- `drivers`
- modelul de acces `chauffeur_*`: RLS on, fără grant `anon`/`authenticated`, acces prin server
- `chauffeur_questionnaire_versions` rămâne neschimbat; `v1` rămâne activ

Nu se creează identități paralele de user, driver, organizație sau vehicul.

## 3. Integritate

- FK `organization_id` pe rădăcinile Academy
- `ON DELETE RESTRICT` pe versiuni, module, lecții, enrolment și progres
- unique `(organization_id, code)` pe curs
- unique `(course_id, version_number)`
- unique `(enrolment_id, lesson_id)`
- unique parțial pentru enrolment activ pe șofer sau learner
- check: exact unul dintre `driver_id` și `learner_id`
- versiunile publicate sunt imuabile; trecerea `published → superseded` este permisă fără a schimba conținutul

## 4. Acces

- RLS activ pe toate tabelele noi
- revoke `public`, `anon`, `authenticated`
- grant `service_role`
- fără policy client în prima migrare, aliniat cu tabelele chauffeur live
- izolarea pe organizație se face prin `organization_id` și verificări server

## 5. Validare și rollback

- validare: `proposed-sql/001-academy-foundation-validate.sql`
- rollback: `proposed-sql/001-academy-foundation-rollback.sql`
- rollback-ul de drop este permis numai înainte de istoric live de învățare
- după enrolment sau progres real: disable + arhivare, nu drop

## 6. Ce rămâne separat

`proposed-sql/future-deferred.sql`:

- examinări formale
- certificate
- acreditare
- badge-uri
- Professional Passport
- acorduri digitale
- rate card-uri comerciale
- subscripții externe
- bucket privat de producție

## 7. Izolare producție verificată

- `isAcademyLocalEnabled()` este fals în producție.
- `shouldPersistAcademyFixtures()` este fals în producție.
- `next start` pe build-ul local: API Academy 404, fără scriere fixture.
- middleware-ul publică doar fonturile `/academy/fonts/*`, nu toate fonturile.

## 8. Decizii owner necesare înainte de Phase 2

1. Aprobarea aplicării primei migrări pe un mediu non-producție, apoi pe VL NEW.
2. Dacă `academy_learners` intră în prima migrare sau rămâne amânat, cu enrolment doar pe `drivers`.
3. Cine poate crea și publica local versus producție.
4. Dacă Driver App va citi Academy în Phase 2 sau mai târziu.
5. Regenerarea `database.types.ts` după migrare.
6. Bucket-ul privat Academy și politica de URL semnat.

## 9. Dependențe exacte pentru Phase 2

- aprobare explicită owner pentru SQL
- proiect țintă confirmat: VL NEW `ruskhucrvjvuuzwlboqn`
- Academy local rămâne izolat până la integrarea DB
- V1 questionnaire, compliance, eligibility, pricing și Driver App rămân neschimbate
- fără publish către șoferi reali până la o aprobare separată
