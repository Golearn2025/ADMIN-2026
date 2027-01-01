# Phase 1B.1 — reconciliere schemă live

**Status:** verificare read-only finalizată. Nicio scriere. Nicio migrare aplicată.

**Data verificării:** 31 decembrie 2026, Europe/Bucharest.

**Reverificare Phase 2A:** 1 ianuarie 2027, Europe/Bucharest. Aceleași constatări de identitate, absență `academy_*` și questionnaire `v1`. Detaliile curente sunt în `ACADEMY-PROJECT-STATUS.md`.

## 1. Identitate proiect

| Câmp | Valoare verificată |
|---|---|
| Nume | VL NEW |
| Referință | `ruskhucrvjvuuzwlboqn` |
| Regiune | `eu-west-1` |
| Status | `ACTIVE_HEALTHY` |

Referința din `.env.local` și URL-ul public coincid cu proiectul așteptat. Identitatea a fost confirmată prin Management API înainte de interogări.

Interogările au folosit `read_only: true`. Nu s-au rulat RPC-uri operaționale. Nu s-au citit rânduri cu PII, documente sau tokenuri. Contoarele de mai jos sunt agregate.

## 2. Ce există live și este relevant pentru Academy

### Identități reutilizabile

| Obiect | Constatare live | Academy |
|---|---|---|
| `organizations` | există, RLS on, PK `id uuid` | REUSE |
| `organization_members` | există, RLS on, `organization_id`, `user_id`, `role` | REUSE pentru staff Admin |
| `drivers` | există, RLS on, `id`, `organization_id`, `user_id` nullable, `status` | REUSE pentru enrolment șofer |
| `vehicles` | există, RLS on | nu este dependență Academy |

Agregate, fără conținut personal: 9 organizații, 141 șoferi.

### Chestionar profesional existent

Tabele `chauffeur_*` prezente: notes, commercial rates, internal scores, profile audit, languages, location scores, profiles, questionnaire drafts/sessions/versions, reopen history, score versions, submission cycles, submissions.

- RLS este activ pe toate tabelele `chauffeur_*`.
- `pg_policies` / `pg_policy` nu returnează nicio policy pe `chauffeur_*`.
- ACL live: doar `postgres` și `service_role`. `anon` și `authenticated` nu au grant pe aceste tabele.
- Funcții: `chauffeur_reopen_questionnaire`, `chauffeur_submit_questionnaire`, `protect_chauffeur_level`, `set_driver_chauffeur_level`. Nu au fost executate.
- Versiuni chestionar: un singur rând, `v1`, `is_active = true`, `published_at` completat. Coloana live este `published_at`, nu `published`.
- Agregate: 5 profiluri, 4 submissions.

Academy nu trebuie să copieze profilul profesional în tabele noi.

### Obiecte Academy

- Nicio relație `academy_*`.
- Nicio funcție `academy_*`.
- Nicio vedere `academy_*` sau `chauffeur_*`.
- Niciun conflict de nume.

### Storage

Bucket-uri live: `chat-images` public, `comms-media` privat, `driver-documents` public, `driver-profile-photos` public, `email-assets` public, `Logo` privat, `profile-images` public, `ringtone` public, `trip-reports` privat, `vehicle-documents` public.

Nu există bucket Academy. Media Academy nu trebuie pusă în bucket-urile publice de documente sau fotografii.

### Migrări

- Istoric live: 338 migrări.
- Ultima migrare live: `20261229150000_phase4_national_insurance_v1`.
- Fișierele Phase 6 din repository, inclusiv cele marcate `unapplied`, nu apar în istoricul live.

## 3. Comparație cu `23-phase-1b-database-proposal.md`

| Subiect | Propunerea 1B | Live | Efect |
|---|---|---|---|
| Tabele `academy_*` | de creat după aprobare | absente | se pot crea fără conflict de nume |
| `organizations` / `drivers` | REUSE | confirmate | FK-urile propuse sunt valide |
| `chauffeur_*` | REUSE, fără copiere | confirmate | Academy rămâne separat |
| Questionnaire `v1` | rămâne activ | confirmat, singura versiune | `v2` nu se activează |
| Types repository | `database.types.ts` fără `chauffeur_` | obiectele există live | types sunt în urmă; regenerarea este task separat |
| RLS chauffeur | presupus | RLS on, zero policies, grant doar `service_role` | Academy poate urma același model server-side |
| Storage Academy | bucket privat ulterior | inexistent | media rămâne locală până la aprobare |
| Learner extern | amânat | nicio identitate Academy | `academy_learners` evită forțarea pe `drivers` |

## 4. Inconsistențe și dependențe

1. `lib/supabase/database.types.ts` nu descrie tabelele `chauffeur_*` existente live.
2. Propunerea 1B menționa policies chauffeur; live, accesul chauffeur este server-only prin `service_role`.
3. Unele bucket-uri de documente și fotografii sunt publice. Academy nu le reutilizează.
4. Repository conține migrări Phase 6 care nu sunt aplicate live. Prima migrare Academy nu trebuie să depindă de ele.
5. `drivers.user_id` este nullable. Enrolment-ul viitor trebuie să lege `drivers.id`, nu să presupună un auth user obligatoriu.
6. Learnerii externi nu au încă identitate. Prima migrare propune `academy_learners`, fără a-i transforma în șoferi operaționali.

## 5. Compatibilitate autentificare

- Admin rămâne pe Supabase Auth + `requireAdminAccess()` + `organization_members`.
- Șoferul operațional rămâne `drivers.id`, cu `organization_id` obligatoriu.
- Academy nu schimbă regulile de compliance sau eligibility.

## 6. Ce nu s-a făcut

- Nicio scriere Supabase.
- Nicio modificare de configurare.
- Nicio migrare.
- Nicio citire de documente, tokenuri sau date personale.
