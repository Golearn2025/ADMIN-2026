# Vantage Academy — Granițe de domeniu

Academy nu deține toate domeniile de mai jos. Pentru fiecare: owner autoritativ, relație cu Academy, clasificare.

## Hartă de ownership

| # | Domeniu | Owner autoritativ | Academy | Clasificare |
|---|---|---|---|---|
| 01 | Identity and accounts | Auth + `drivers` / viitor learner account | Citește; nu creează driver din learner | Verificat + propunere |
| 02 | Partner companies and organisations | `organizations`, `compliance_subcontractors`, `partner_*` | Org scope; nu rescrie partner billing | Verificat |
| 03 | Driver onboarding | Driver App + `create_driver_onboarding` + documente | Nu înlocuiește onboarding | Verificat |
| 04 | Professional chauffeur profiling | `chauffeur_*` + chestionar v1 | Reuse; fără profil duplicat | Verificat |
| 05 | Driver requested rates | `chauffeur_commercial_rates` / Q17 | Doar intelligence; nu payout | Verificat + direcție confirmată |
| 06 | VL standard payout rates | Prices: `payout_escalation_tiers`, `driver_pricing_factor`, `service_item_payout_rules` | Nu calculează payout | Verificat |
| 07 | Commercial agreements | Neexistă ca rate card contractual Academy | Nu inventa acord din Q17 | Decizie deschisă |
| 08 | Academy training | Academy (propus) | Owner | Propunere |
| 09 | Professional assessments | Academy (propus) | Owner | Propunere |
| 10 | Certification | Academy (propus) | Owner pentru completion certificate | Propunere |
| 11 | Operational accreditation | Decizie: Academy emite status; eligibility rămâne separat | Nu scrie eligibility | Decizie deschisă |
| 12 | Annual recertification | Academy (propus) | Owner ciclu training | Propunere |
| 13 | Achievement badges | Academy (propus), pe metrici owned de surse existente | Emite badge; nu inventează booking | Propunere |
| 14 | Professional passport | Academy agregă; sursele rămân la ownerii lor | Read-model | Propunere |
| 15 | Performance and verified experience | Bookings, ratings, GPS, wait events | Citește agregat; nu rescrie trip | Verificat parțial |
| 16 | Compliance | `driver_compliance_v3`, documente, MOT | În afara Academy | Verificat |
| 17 | Job eligibility | `driver_job_eligibility` | În afara Academy | Verificat |
| 18 | Payments and subscription entitlements | Stripe + membership/subscriptions existente; Academy entitlement viitor | Certificat ≠ abonament | Direcție confirmată |

## Relații obligatorii

- Un learner extern nu trebuie să devină `drivers`.
- Un șofer nu devine job-eligible pentru că a terminat un curs.
- Completion certificate ≠ acreditare operațională curentă.
- Abonament comercial ≠ calificare câștigată.
- Requested rates ≠ VL standard driver rate card ≠ approved commercial exception ≠ contractually accepted rate card ≠ actual booking payout ≠ customer price.

## Reguli comerciale (direcție confirmată)

- Tarifele cerute de șofer sunt informative: profil profesional și intelligence de piață.
- Nu determină automat payout-ul Vantage Lane.
- Vantage Lane își stabilește standardele de remunerare.

### Distincții

| Concept | Sursă verificată | Rol |
|---|---|---|
| Driver requested rates | Q17 / viitor Q24, `chauffeur_commercial_rates.amount_gbp` | Informativ |
| VL standard driver rate cards | Viitor Domain B; azi payout-ul live rămâne factor de marketplace | Standard contractual propus; neimplementat |
| Approved commercial exceptions | Nu există ca obiect dedicat | Decizie deschisă |
| Contractually accepted rate cards | Nu există ca obiect Academy | Decizie deschisă |
| Actual booking payout | `internal_leg_financials.driver_*_payout_pence`; views `admin_driver_payout_jobs_v1` | SSOT payout efectiv; marketplace-ul pe factor rămâne neschimbat în Phase 1A |
| Customer pricing | Prices → Vehicle Rates și celelalte taburi `pricing_*`; `service_items.price_pence` | Preț client NET |
| Live marketplace payout factors | Prices → Driver Tiers / `payout_escalation_tiers.driver_payout_factor` | Mecanism live verificat; Phase 1A nu îl modifică |

## Verificare modul Prices

**Verificat pe v1.19.** Pagina `app/(admin)/prices/page.tsx` și API `app/api/admin/pricing/route.ts` administrează **ambele**:

1. **Customer pricing**
   - Tab `Vehicle Rates` → `pricing_vehicle_rates`: `base_fare_pence`, `per_mile_*`, `hourly_rate_pence`, `daily_rate_pence`, `minimum_fare_pence`, etichete `(NET)`.
   - Taburi Time / Airport / Zone / Hourly / Daily / Return / Fleet / Rounding.
   - `service_items.price_pence` etichetat `Client price (NET)`.
   - Contract daily: `docs/DAILY_PRICING_ENGINE_CONTRACT.md` — SSOT client `daily_rate_pence`.

2. **Driver remuneration**
   - Tab `Driver Tiers` → `payout_escalation_tiers.driver_payout_factor`.
   - Tab `Driver Bonuses` → `service_item_payout_rules.payout_value`.
   - `pricing_versions.driver_pricing_factor` etichetat `Driver ×`.
   - API allow-list include explicit `payout_escalation_tiers` și `service_item_payout_rules`.

Payout-ul efectiv pe cursă nu se editează ca „preț Academy”. Se citește din financials/payout views, conform `.cursor/rules/driver-payouts.mdc`.

Academy **nu modifică** Prices și **nu modifică** pricing backend.

## Ce rămâne în sistemele existente

- Onboarding, documente, OCR, MOT, compliance counters.
- Dispatch, accept, eligibility, enforcement.
- Customer pricing și driver payout.
- Rating booking și GPS history.
- Membership customer (`customer_memberships`) — nu este Academy subscription.

## Ce poate deține Academy după aprobare

Catalog cursuri, versiuni, materiale, enrolment șofer VL, progres, question bank, attempts, completion certificates, badge rules, passport read-model, ciclu de recertificare. Acreditarea operațională numai după decizie, și fără scriere în eligibility până la o decizie separată.
