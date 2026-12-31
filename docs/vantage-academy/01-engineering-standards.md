# Vantage Academy — Engineering standards (propunere)

**Tip:** rulebook propus, aliniat la repo-ul actual.  
**Nu este încă regulă Cursor activă.** Devine obligatoriu după aprobare.  
**Sursa alinierii:** `AGENTS.md`, `tsconfig.json`, `app/(admin)`, `app/api/admin`, `lib/features`, `components/table`, `lib/auth`, `docs/git-workflow.md`.

## 1. Reguli obligatorii

1. Fără logică de business autoritativă în componente UI.
2. Fără logică de business duplicată.
3. Fără surse de adevăr duplicate.
4. Fără tarife comerciale hardcoded.
5. Fără praguri de assessment hardcoded în UI.
6. Fără culori hardcoded acolo unde există design tokens.
7. Fără sisteme de tabel duplicate.
8. Fără sisteme de autentificare duplicate.
9. Fără identități de șofer duplicate.
10. Fără acces privilegiat la baza de date din client.
11. Fără dependențe nenecesare.
12. Fără straturi arhitecturale nenecesare.
13. Fără ruperea funcționalității existente de producție.

Înainte de un component nou: se verifică `components/ui`, `components/common`, `components/table`, `components/layout`.

## 2. Arhitectură

**Verificat:** Admin este un modular monolith Next.js. UI în `app/(admin)`, API în `app/api/admin`, domenii în `lib/` și `lib/features/`.

**Propunere Academy:**

```text
app/(admin)/academy/          pagini Admin
app/api/admin/academy/        API Admin
app/api/driver/academy/       API Driver App (când va fi cazul)
lib/academy/                  servicii, validare, lifecycle, contracte
components/academy/           doar UI specific Academy, după reuse
```

Nu se introduce un framework nou de state, un al doilea ORM sau un serviciu separat.

## 3. Structură și naming

- Foldere: kebab-case pentru rute (`/academy/courses`).
- Fișiere componentă: PascalCase (`CourseTable.tsx`) sau convenția deja folosită în folderul țintă.
- Servicii: `lib/academy/<capability>.ts`.
- Tipuri partajate: `lib/academy/contracts.ts`.
- Tabele conceptuale: prefix `academy_`, snake_case. Vezi `04-database-blueprint.md`.
- Statusuri: constante în `lib/academy`, nu stringuri împrăștiate în UI.
- Bani: pence în stocare și API; formatare GBP doar la afișare. Aceeași regulă ca payouts.

## 4. Responsabilități

| Strat | Face | Nu face |
|---|---|---|
| UI Admin / Driver App | Afișare, input, navigare | Calcul de pass/fail, eligibility, payout |
| API route | Auth, autorizare, validare input, apel serviciu | SQL ad-hoc de business, secrete în response |
| `lib/academy` | Reguli Academy, versionare, scoring aprobat | Acces UI, pricing VL, compliance |
| DB | Invariante, unicitate, istoric imuabil | Reguli doar în client |
| Sisteme existente | Identitate, compliance, eligibility, payout, booking | Să fie rescrise de Academy |

## 5. Acces la date

**Verificat:** client privilegiat = `createAdminClient()` / `createTypedAdminClient()` în `lib/supabase/admin.ts`, doar pe server. Browser-ul folosește sesiunea utilizatorului.

Reguli Academy:

- Citirile și scrierile Academy trec prin API server.
- Service role nu ajunge în client.
- Nu se citesc tabele Academy direct din React cu service role.
- View-urile SSOT existente rămân sursa pentru payout, compliance, liste Admin.

## 6. API

- Admin: `requireAdminAccess()` din `lib/auth/require-admin.ts`.
- Org: `getCurrentOrg()` din `lib/auth/org.ts`.
- Răspuns: JSON, erori fără PII.
- Driver App: identitate din sesiunea șoferului, nu din `driver_id` trimis liber de client.
- Learner extern (viitor): auth separat de contul operațional de șofer, fără a crea automat un `drivers` row.

## 7. Bază de date și migrări

- Migrări doar în `supabase/migrations/`, naming `YYYYMMDDHHMMSS_description.sql`.
- O migrare Academy nu modifică `driver_job_eligibility`, `driver_accept_job`, compliance sau pricing.
- Timestamp după ultima migrare acceptată pe branch-ul sincronizat.
- RLS activ; fără grant `anon` pe tabele Academy.
- Phase 0B nu creează migrări.

## 8. Validare, erori, TypeScript

- `tsconfig.json` are `strict: true`. Academy rămâne strict.
- Validare pe server, același stil ca `lib/chauffeur-profile/questionnaire/validation.ts`.
- UI poate valida pentru UX; serverul decide.
- Erori: mesaj sigur pentru utilizator; detaliu intern în log fără PII.
- Draft incomplet este permis; submit-ul cere contractul versiunii publicate.

## 9. Auth și permisiuni

**Verificat:** layout Admin (`app/(admin)/layout.tsx`) cere `getUserRole().hasAccess`. Roluri de acces Admin în `lib/auth/roles.ts`: `root`, `owner`, `admin`.

Academy Admin refolosește acest mecanism. Nu se creează login Academy separat în Admin.

Rolurile live și UI au inconsistențe moștenite. Vezi `09-security-and-permissions.md`. Academy nu le „repară” în acest branch.

## 10. Audit și versionare

- Orice publish, enroll, attempt, issue/revoke certificat, accreditation change se auditează.
- Versiunile publicate sunt imuabile.
- Attempt-ul și certificatul păstrează `course_version_id` / `assessment_version_id`.
- Model de referință existent: `chauffeur_submission_cycles`, `chauffeur_submissions`, `chauffeur_profile_audit`.

## 11. Testing

**Verificat:** testele proiectului rulează cu `tsx --test`, de exemplu `test:driver-profile`.

Academy:

- teste pe lifecycle, versionare, pass/fail după reguli aprobate, separarea certificat/acreditare/eligibility;
- fără teste care scriu în producție;
- UI: loading, empty, error, permisiuni.

## 12. UI, accesibilitate, performanță, mobil

- Admin: tokeni din `app/globals.css` și `tailwind.config.ts`.
- Tabel: `DataTableShell`.
- Primitive: `Button`, `Badge`, `Dialog`, `Input`, `Select`, `Checkbox`, `Textarea`, `Tabs`.
- Focus vizibil ca la componentele Radix existente.
- Liste: paginare server sau `DataTableShell`, fără încărcare nelimitată.
- Conținutul de curs vine din API. Driver App nu se rebuild-uiește pentru text sau video nou.
- Componentele React web **nu** se copiază în React Native. Se partajează contractele TypeScript, nu JSX-ul.

## 13. Documentație

- Documentele Academy stau în `docs/vantage-academy/`.
- Identificatorii tehnici rămân în engleză.
- O propunere nu se descrie ca implementată.
- Fără PII și fără secrete.

## 14. Definition of Done (propunere, după aprobarea implementării)

- Respectă acest rulebook.
- Reuse UI verificat.
- Auth și RLS verificate.
- Teste `tsx --test` pentru regulile noi.
- Fără modificare eligibility/compliance/pricing.
- Fără PII în log/Git.
- Documentația fazei actualizată.
- Review owner înainte de merge în `main`.
