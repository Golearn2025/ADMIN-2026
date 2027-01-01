# Phase 1A.2 — prototip interactiv izolat

**Status:** prototip local cu date fictive. Concept C este experiența implicită. Conceptele A și B rămân pentru comparație. Nu este producție.  
**Locație:** `prototypes/vantage-academy/phase-1a/`  
**Istoric:** acest document descrie prototipul Phase 1A. Phase 1B și Phase 1B.1 au fost implementate ulterior pe `2026-12-31-v1.22`. Implementarea de producție rămâne neaprobată. Continuarea: `ACADEMY-PROJECT-STATUS.md`.

## De ce arhitectură statică izolată

Repo-ul Admin este Next.js și cere auth pe rutele de producție. Worktree-ul Academy nu are `node_modules`. Phase 1A nu instalează dependențe și nu înregistrează rute noi în aplicația de producție.

Prototipul este un set de fișiere HTML/CSS/JS statice, servite local. Nu apelează API-uri de producție, nu autentifică utilizatori reali și nu scrie în Supabase.

`DataTableShell` și `PageHeader` sunt componente React cuplate de Admin. Prototipul Admin reutilizează tokenii din `app/globals.css`, ierarhia `PageHeader` și contractul de interacțiune al `DataTableShell` (search, filters, sort, pagination, row open). Nu importă modulele React de producție, ca să rămână izolat.

Experiența șoferului folosește Concept C, Vantage Lane Signature, cu Manrope, fundal `#FAF9F7` și accente champagne. Conceptele A și B rămân disponibile doar pentru comparație. Logica chestionarului rămâne comună. Admin-ul prototip păstrează tokenii și modelul de interacțiune al Admin-ului de producție. Demonstrația Academy este separată de assessment-ul inițial de integritate.

Logo-ul oficial folosit local este derivat din bucket-ul Supabase `Logo`, obiectul `Vantage Lane Logo NEW.webp` (2000×2000). Admin-ul de producție îl servește prin `/api/brand/logo`; profilul public de șofer folosește `/api/driver-profile/logo`. Copiile de prototip sunt `assets/vantage-lane-logo-new.webp`, lockup 1247×1188 și simbol 464×754. Nu s-au găsit în repo variante SVG, orizontale separate, doar-alb sau doar-champagne. Artwork-ul oficial este auriu și alb, destinat unui fundal închis, de aceea lockup-ul stă pe o placă charcoal, cu raportul de aspect păstrat. Prototipul nu apelează Storage-ul de producție.

## Deschidere locală

Din worktree-ul `ADMIN-2026-academy`:

```bash
python3 -m http.server 4173 --directory prototypes/vantage-academy/phase-1a
```

Apoi:

- Hub: `http://127.0.0.1:4173/`
- Driver: `http://127.0.0.1:4173/driver/`
- Admin: `http://127.0.0.1:4173/admin/`
- Galerie vizuală: `http://127.0.0.1:4173/gallery/`
- Fotografii: `http://127.0.0.1:4173/gallery/photography.html`
- Arhivă capturi: `http://127.0.0.1:4173/review/concept-c-visual-review.zip`

Starea stă în `localStorage`, cheia `vantage.academy.phase1a.mock`. Nu părăsește browserul.

## Scenarii

1. New chauffeur completing onboarding.
2. Existing chauffeur with a partially completed v1 profile.

Hub-ul permite schimbarea și resetarea scenariului.

## Driver

Include welcome, progres, navigare pe secțiuni, toate secțiunile V2, condiționale, limbi, aeroporturi expandabile, disponibilitate săptămânală, editor de tarife, scenarii de integritate, save/resume, review, editare, submit simulat, ecran de completion.

Etapele 01–04 și 10–16 apar ca placeholder-e etichetate.

## Admin

Dataset fictiv de 18 șoferi. Dashboard, tabel, filtre, detaliu pe taburi, acțiuni mock. Submit-urile din prototipul Driver apar în același store local.

Review-ul de profil nu este aprobare de compliance și nu este activare de cont.

## Separarea straturilor

| Strat | Fișier |
|---|---|
| Definiții chestionar | `js/definitions.mjs` |
| Date mock | `js/mock-data.mjs` |
| Validare | `js/validation.mjs` |
| Condiții | `js/conditions.mjs` |
| Tarife / pence | `js/rates.mjs` |
| Integritate internă | `js/integrity.mjs` |
| Store local | `js/store.mjs` |
| UI Driver | `driver/driver.mjs` |
| UI Admin | `admin/admin.mjs` |
| Prezentare tarife, aeroporturi, progres | `js/presentation.mjs` |
| Etichete British English | `js/labels.mjs` |
| Galerie de review | `gallery/index.html` |

Regulile de business nu stau în componentele vizuale.

## Teste

```bash
node --test prototypes/vantage-academy/phase-1a/tests/prototype.test.mjs
```

## Ce nu face

- Nu este înregistrat în `lib/nav.ts`.
- Nu este expus prin deploy.
- Nu folosește date reale de șofer.
- Nu afișează tarife VL reale.
