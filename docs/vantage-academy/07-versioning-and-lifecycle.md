# Versionare și lifecycle Academy

**Status:** versionarea locală de curs este implementată în Phase 1B/1B.1. Publish-ul de producție, examenele și certificatele rămân neaprobate.  
Pragurile de promovare **nu sunt aprobate**. UI nu hardcodează 90% sau alt prag. Continuarea: `ACADEMY-PROJECT-STATUS.md`.

## Principiu

O versiune publicată rămâne reproductibilă. Certificatul pointează la versiunea parcursă, nu la „cursul curent”.

Model de referință existent: chestionarul `v1` + `chauffeur_submission_cycles` + submissions imuabile.

## Lifecycle pe obiect

| Obiect | Stări conceptuale | Regulă |
|---|---|---|
| Course | draft → published → retired | Publish creează/activează o Course version |
| Course version | draft → published → superseded | După publish: imuabil |
| Module / Lesson / Material | draft în versiune | După publish: imuabile; schimbarea = versiune nouă de curs |
| Enrolment | invited → active → completed / withdrawn / expired | Legat de o `course_version_id` |
| Lesson progress | not_started → in_progress → completed | Nu înlocuiește assessment |
| Question bank | active | Container |
| Question version | draft → published | Folosită prin snapshot în assessment |
| Assessment version | draft → published → superseded | Regulile de trecere trăiesc aici, după aprobare |
| Attempt | started → submitted → scored / expired / void | Un attempt aparține unei assessment version |
| Submitted answers | imuabile după submit | Corecție = void + attempt nou, nu editare tăcută |
| Assessment result | issued | Nu se recalculează cu reguli noi |
| Completion certificate | issued → revoked | Istoric; nu expiră automat ca acreditarea |
| Accreditation | pending → active → expired / suspended / revoked | Status curent; BUSINESS DECISION |
| Renewal cycle | open → completed / overdue | Anual; separat de years of service |

## Efectul unei schimbări de lecție sau examen

### Learner nou
Primește versiunea publicată curentă. Nu vede draft-ul.

### Learner în progress
**Propunere implicită, cere confirmare:** rămâne pe versiunea pe care s-a înscris, până termină sau până la o migrare explicită de enrolment.  
Nu se schimbă conținutul sub picioare.

### Learner deja completed
Păstrează progress, result și certificate pe versiunea veche. Un curs nou poate cere recertificare; nu rescrie completion-ul vechi.

### Certificate istorice
Rămân valide ca **dovadă de completion pe versiunea X**. Verificarea publică reproduce acea versiune. Revocarea e eveniment separat, auditat.

### Recertificare anuală
Deschide un ciclu nou, pe versiunea publicată cerută de ciclu. Certificatul anual nou nu șterge certificatele anterioare. Expirarea acreditării curente nu șterge istoricul.

## Ce nu se face

- Nu se editează o lecție publicată in-place.
- Nu se recalculează attempt-uri vechi cu answer key nou.
- Nu se leagă automat completion de `driver_job_eligibility`.
- Nu se tratează subscription ca renewal de certificat.

## Decizii deschise

- Dacă learnerul în progress poate fi mutat pe versiune nouă.
- Regula de trecere a examenului.
- Numărul de attempt-uri.
- Dacă recertificarea cere re-parcurgere integrală sau doar assessment.
- Dacă un certificate revoked invalidează acreditarea curentă.
