# Vantage Academy — Arhitectură de sistem

## Context verificat

| Componentă | Stare |
|---|---|
| Admin CRM | Next.js App Router, worktree v1.19 pe v1.17 |
| Driver App | repo separat `Vantage-Lane-App-Driver`; fără Academy și fără chestionar profesional |
| Backend pricing | `Vantage-Lane-Backend-Pricing`; Academy nu îl modifică |
| DB | Supabase VL NEW, schema `public` ca SSOT aplicație; există și schema `private` |
| Auth Admin | Supabase Auth + `organization_members` + `getUserRole()` |
| Notificări | enqueue Admin + backend OneSignal/email separat |
| Plăți | Stripe pe booking/membership existente |
| PDF | `pdfkit` deja în Admin (`package.json`) |

Academy **nu există** în cod sau în DB.

## Propunere

Academy este un domeniu în Admin, nu un produs izolat.

```text
Admin UI  ->  /api/admin/academy/*  ->  lib/academy  ->  academy_* (VL NEW)
Driver App -> /api/driver/academy/* ->  lib/academy  ->  aceleași contracte
Sisteme existente (drivers, compliance, eligibility, pricing, bookings)
        ^
        |  Academy citește identitate; nu scrie eligibility
```

### De ce nu repo / DB / backend separate

- Identitatea șoferului este `drivers.id`.
- Auth Admin există.
- Conținutul trebuie administrat fără deploy mobil.
- Un stack nou ar dubla useri, orgs și permisiuni.

### Canale

| Canal | Rol | Status |
|---|---|---|
| Admin CRM | catalog, versiuni, review, acreditare, passport intern | Direcție confirmată |
| Driver App | learning player, progres, certificate proprii | Direcție confirmată |
| Host `profile.vantage-lane.com` | chestionar profesional existent | Verificat; rămâne profil, nu LMS |
| Portal Academy | learneri externi | Capabilitate viitoare |
| Vantage Omni | integrare ulterioară | Capabilitate viitoare |

## Contracte partajate vs UI

- **Partajat:** tipuri TypeScript pentru Course, Enrolment, Attempt, Certificate, Accreditation, progress.
- **Nepartajat automat:** componente React Admin vs ecrane React Native.
- Driver App își construiește UI nativ pe aceleași API-uri.

## Storage și media

**Propunere:** bucket privat Academy + URL semnat.  
**Interzis:** bucket-urile publice `driver-documents`, `vehicle-documents`, `driver-profile-photos` pentru materiale Academy sau dovezi de examen.

Video: fișier sau URL controlat, redat în player. Vendor nou doar după decizie.

## Certificate

- Generare server-side.
- Token opac pentru verificare publică viitoare.
- Certificatul de completion ≠ acreditarea operațională curentă.
- `pdfkit` poate fi evaluat; nu se adaugă dependență nouă în Phase 0B.

## Job-uri și recertificare

**Capabilitate viitoare:** job programat pentru ciclul anual.  
Nu se leagă de enforcement. Recertificarea produce un nou ciclu Academy; nu schimbă singură `driver_job_eligibility`.

## Notificări

Reuse: regulile și enqueue-ul existente de communications. Fără canal paralel. Template-urile Academy se definesc după aprobare.

## Plăți

**Direcție confirmată:** șoferii VL — gratuit.  
**Viitor:** Stripe pentru learneri externi. Entitlement-ul de abonament nu emite certificat.

## Integrare cu profilul profesional

Chestionarul `chauffeur_*` rămâne SSOT pentru profilul autodeclarat. Academy îl poate **afișa**; nu creează `academy_professional_profiles`.  
Phase 1A propune V2 pe același profil, fără a publica versiunea și fără a crea un al doilea store de producție. Prototipul folosește doar mock local.

## Compatibilitate

v1.19 pornește din v1.17. Orice implementare ulterioară trebuie să rămână compatibilă cu producția și să aștepte sincronizarea cu v1.18. Vezi `10-implementation-roadmap.md`.
