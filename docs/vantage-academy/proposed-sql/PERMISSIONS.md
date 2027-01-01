# Academy database permissions matrix

Proposed only. Not applied.

## Roles

| Role | Table access | RLS | Notes |
|---|---|---|---|
| `anon` | none | deny policies | No direct Academy access |
| `authenticated` | none | deny policies | No direct Academy access |
| `service_role` | least privilege below | bypasses RLS | Server must authorise and scope by `organization_id` |
| table owner / migration role | owner rights | bypass unless FORCE RLS | Used only for approved apply and rollback |

## Table grants for `service_role`

| Table | SELECT | INSERT | UPDATE | DELETE | TRUNCATE |
|---|---|---|---|---|---|
| `academy_media` | yes | yes | yes | yes, unpublished only | no |
| `academy_courses` | yes | yes | yes | yes, no published history | no |
| `academy_course_versions` | yes | yes | yes | yes, draft only | no |
| `academy_modules` | yes | yes | yes | yes, draft only | no |
| `academy_lessons` | yes | yes | yes | yes, draft only | no |
| `academy_learners` | yes | yes | yes | yes, no education history | no |
| `academy_enrolments` | yes | yes | yes | no | no |
| `academy_lesson_progress` | yes | yes | yes | no | no |
| `academy_audit` | yes | yes | no | no | no |

`GRANT ALL` is not used. `TRUNCATE`, `REFERENCES` and `TRIGGER` are not granted to `service_role`.

## Functions

| Function | Security | `search_path` | `PUBLIC` / `anon` / `authenticated` | `service_role` |
|---|---|---|---|---|
| trigger and helper functions, including `academy_lock_enrolment_identities` | INVOKER | `public, pg_temp` | no execute | execute, required to fire triggers |
| `academy_link_learner_to_driver` | INVOKER | `public, pg_temp` | no execute | execute |
| `academy_create_draft_course` (proposed 003, not applied) | INVOKER | `public, pg_temp` | no execute | execute |

No `SECURITY DEFINER` function is created.

Proposed table `academy_command_idempotency` (003, not applied): `service_role` SELECT and INSERT only. No UPDATE, DELETE or TRUNCATE. `anon` and `authenticated` have no grants.

## Database-enforced guarantees

- Organisation columns and composite foreign keys
- Driver and learner organisation triggers
- Published content and historical media immutability, including OLD and NEW parents
- Completed enrolment and progress freeze
- Enrolment and progress delete bans
- Append-only audit
- Cycle and active-enrolment uniqueness, including concurrent inserts
- Conversion idempotency and cross-organisation rejection
- Least-privilege grants and denied client roles

## Application-enforced guarantees

- `requireAcademyAdmin()` / `requireAdminAccess()` and later driver authentication
- Organisation chosen by the server, never by the browser
- Live repository reads and writes filtered by authorised `organization_id`
- Live repository refuses deletes, reset and local fixture IDs
- Privileged credentials stay server-side

`service_role` bypasses RLS. RLS and deny policies protect against client roles. They do not isolate tenants for `service_role`. Tenant isolation for the privileged server role is composite SQL plus server scoping.
