# Securitate și permisiuni Academy

Phase 0B nu modifică permisiuni, bucket-uri sau producție.  
Riscurile de mai jos sunt **moștenite** din Phase 0. Nu au fost re-testate intruziv acum.

## Model propus Academy

- Admin: același login, `requireAdminAccess()`, org scope.
- Driver App: sesiunea șoferului; serverul leagă `auth` de `drivers.id`.
- Learner extern (viitor): cont propriu; fără service role în client.
- Tabele Academy: RLS on; fără `anon`; scrieri prin server.
- Certificate verification: token opac hash-uit.
- Exam answer keys: server-only.
- Media: bucket privat + signed URL.
- Audit pe publish, grade, certificate, accreditation, badge correction.

Academy nu introduce al doilea sistem de auth Admin.

## Riscuri moștenite

### 1. Bucket-uri publice de documente

**Verificat Phase 0:** `driver-documents`, `vehicle-documents`, `driver-profile-photos` au `public = true`.  
**Impact:** documente personale pot fi citite dacă URL-ul e cunoscut.  
**Academy:** nu folosește aceste bucket-uri.  
**Remediere:** owner + securitate documente / Class A follow-up. Depinde de aprobare storage privat. În afara branch-ului Academy.

### 2. `driver_accept_job` permissions

**Verificat Phase 0:** EXECUTE pentru `PUBLIC`, `anon`, `authenticated`; 2 overload-uri; nu apelează `driver_job_eligibility`; un overload menționează `can_receive_jobs`.  
**Impact:** risc operațional de acceptare, independent de Academy.  
**Academy:** nu apelează și nu modifică acest RPC.  
**Remediere:** owner eligibility/dispatch, după v1.18, cu aprobare. Enforcement rămâne oprit.

### 3. Istoric migrări lipsă pentru Phase 6/6B

**Verificat Phase 0:** `driver_job_eligibility` live are comentariul Phase 6B; `schema_migrations` se oprea la `20261229150000` / `phase4_national_insurance_v1`.  
**Impact:** drift între fișiere locale și istoricul remote.  
**Academy:** nu aplică SQL; migrările viitoare trebuie să țină cont de drift.  
**Remediere:** owner compliance/DB, reconciliere istoric, fără a amesteca Academy.

### 4. Tipuri DB generate incomplete

**Verificat pe v1.19:** `lib/supabase/database.types.ts` nu conține `chauffeur_*`. Store-ul chauffeur folosește client untyped.  
**Impact:** Academy ar moșteni același gol dacă tipurile nu se regenerează.  
**Remediere:** regenerare types după sincronizare, task separat, nu în Phase 0B.

### 5. Inconsistențe de roluri

**Verificat:** `lib/auth/roles.ts` permite Admin `root|owner|admin`. Live Phase 0: `organization_members` avea `root`, `admin`, `kiosk`. Team UI menționează și `operator`. `canManagePricing` cere `root|owner|admin`.  
**Impact:** autorizare neuniformă.  
**Academy:** folosește `requireAdminAccess` existent; nu inventează rol Academy până la decizie.  
**Remediere:** owner Admin auth, în afara Academy.

## Ownership remediere

| Risc | Owner recomandat | Dependență | Academy |
|---|---|---|---|
| Storage public | Document security | Aprobare privatizare | Nu folosește bucket-urile |
| `driver_accept_job` | Eligibility / Driver App | v1.18 + aprobare | Nu atinge |
| Migration history 6/6B | Compliance DB | Reconciliere | Așteaptă |
| Types incomplete | Admin platform | Regenerare | După sync |
| Roluri | Admin auth | Decizie roluri | Reuse `requireAdminAccess` |

## Date personale Academy (viitor)

Răspunsuri examen, progres, certificate: date personale.  
Passport public: doar agregate aprobate.  
Fără PII în log, Git sau rapoarte.
