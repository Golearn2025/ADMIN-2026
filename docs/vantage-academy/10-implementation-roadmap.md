# Roadmap și dezvoltare concurentă

Phase 0B s-a oprit la documentație. Phase 1A adaugă specificație de programme, profil V2 și un prototip izolat. Implementarea de producție rămâne neaprobată.

## Stare Git

Starea de continuare este în `ACADEMY-PROJECT-STATUS.md`. Verifică Git înainte de reluare.

- Worktree curent Academy: `ADMIN-2026-v1.22`, branch `2026-12-31-v1.22`.
- Worktree istoric Phase 1A: `ADMIN-2026-academy`, branch `2026-12-31-v1.19`.
- Admin, Compliance și Eligibility: `ADMIN-2026`, branch `2027-01-01-v1.23`.
- Nu se creează un branch nou pentru fiecare fază.

## Plan de sincronizare ulterior (neexecutat)

După ce v1.18 este acceptat și ajunge pe `main`:

1. Confirmă `origin/main` = versiunea v1.18 validată.
2. În worktree-ul `ADMIN-2026-academy`, pe `2026-12-31-v1.19`, adu `main` fără a pierde commit-urile Academy (merge sau rebase, după regula owner).
3. Rezolvă conflicte fără a rescrie munca v1.18.
4. Regenerează types doar dacă owner aprobă.
5. Abia apoi începe implementarea Academy.

Phase 0B **nu** execută acești pași.

## Fișiere și obiecte de neatins până atunci

- Tot workspace-ul `/Users/kkk/CascadeProjects/ADMIN-2026` (v1.18).
- `app/(admin)/drivers/**`, `components/documents/**`, `lib/compliance/**`, `lib/document-intelligence/**`, `lib/eligibility/**`.
- `lib/nav.ts` — doar după freeze, pentru un item Academy.
- `lib/supabase/database.types.ts` — regenerare ulterioară.
- Migrări `20261231*` de compliance/MOT.
- RPC `driver_job_eligibility`, `driver_accept_job`.
- Prices / pricing backend.
- `AGENTS.md` și Cursor rules — actualizare doar după aprobare, nu în 0B.

## Capabilități dezvoltabile independent mai târziu

După sync și aprobare:

- Catalog cursuri Admin pe `DataTableShell`.
- Editor versiuni draft, fără publish în producție până la review.
- Read-only preview profil `chauffeur_*` în Academy, fără schema nouă de profil.
- Contracte TypeScript `lib/academy`.

## Capabilități care așteaptă

- Orice UI în Drivers.
- Legătura accreditation → eligibility.
- Player Driver App (repo separat, autorizare owner).
- Learner extern, Stripe, portal, Omni.
- Passport verified hours/mileage.
- Remedierea riscurilor moștenite.

## Faze propuse după 0B

1. **Phase 1 — Foundation docs already done; next = aprobare + sync v1.19.**  
2. **Phase 2 — Admin catalog skeleton** (UI + API read), fără a rupe producția.  
3. **Phase 3 — Versioned content publish.**  
4. **Phase 4 — Enrolment șoferi VL + progress Admin.**  
5. **Phase 5 — Driver App player.**  
6. **Phase 6 — Assessments + completion certificates.**  
7. **Phase 7 — Accreditation / recertificare, fără eligibility automată.**  
8. **Phase 8 — Passport/badges pe metrici verificate.**  
9. **Phase 9 — Learner extern + entitlement plătit.**

Fiecare fază cere aprobare. Enforcement rămâne oprit.

## Phase 1A — stare

- Documentație programme, V2, integritate, scoring, registru de reguli.
- Prototip izolat în `prototypes/vantage-academy/phase-1a/`.
- Fără rute de producție, fără DB, fără commit până la aprobare.

## Definition of stop pentru 1A

Documentație Academy + prototip local. Fără implementare de producție și fără Phase 1B fără aprobare explicită.

## Phase 1B.1 — stare locală

- Admin builders structurați, management local de curs și template-uri 01–09.
- Verificare live read-only VL NEW.
- SQL propus în `docs/vantage-academy/proposed-sql/`, neaplicat.
- Phase 2 așteaptă aprobare explicită pentru orice schimbare de bază de date.
