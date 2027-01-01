# Academy foundation relationships

Proposed only. Not applied.

```mermaid
erDiagram
  ORGANIZATIONS ||--o{ ACADEMY_MEDIA : owns
  ORGANIZATIONS ||--o{ ACADEMY_COURSES : owns
  ORGANIZATIONS ||--o{ ACADEMY_LEARNERS : owns
  ORGANIZATIONS ||--o{ ACADEMY_ENROLMENTS : owns
  ORGANIZATIONS ||--o{ ACADEMY_AUDIT : owns
  DRIVERS ||--o{ ACADEMY_ENROLMENTS : "vl chauffeur"
  DRIVERS ||--o| ACADEMY_LEARNERS : "linked after conversion"
  ACADEMY_LEARNERS ||--o{ ACADEMY_ENROLMENTS : "external or converted history"
  ACADEMY_COURSES ||--o{ ACADEMY_COURSE_VERSIONS : versions
  ACADEMY_COURSE_VERSIONS ||--o{ ACADEMY_MODULES : contains
  ACADEMY_MODULES ||--o{ ACADEMY_LESSONS : contains
  ACADEMY_MEDIA ||--o{ ACADEMY_COURSE_VERSIONS : cover
  ACADEMY_MEDIA ||--o{ ACADEMY_LESSONS : optional
  ACADEMY_COURSE_VERSIONS ||--o{ ACADEMY_ENROLMENTS : "one cycle"
  ACADEMY_ENROLMENTS ||--o{ ACADEMY_LESSON_PROGRESS : progress
  ACADEMY_LESSONS ||--o{ ACADEMY_LESSON_PROGRESS : lesson
```

- Every Academy table stores `organization_id`.
- Cross-table Academy FKs are composite with `organization_id` or parent identity.
- `drivers` is reused and is not altered. Driver organisation match is a trigger.
- A converted learner keeps `academy_learners.id`. Existing learner enrolments stay usable. New enrolments use `drivers.id`.
- Recertification inserts a new enrolment `cycle_number`. Historical progress stays on the previous enrolment.
- Published versions freeze modules, lessons and referenced media. A revision uses a new draft version.
- Completed enrolments and progress keep identity, answers, timestamps and organisation.
- Future assessment, certificate and annual badge tables can reference `academy_course_versions`, `academy_enrolments`, `drivers` and `academy_learners` without rebuilding the foundation.
