# Vantage Lane Chauffeur Programme — Master plan

**Status:** Phase 1B și Phase 1B.1 sunt implementate local pe `2026-12-31-v1.22`. Phase 2A a finalizat local modelul minim de bază de date și repository-ul viitor, dezactivat. Migrările nu sunt aplicate.  
**Nu este aprobare de implementare în producție.**  
**Branch curent:** `2026-12-31-v1.22`  
**Worktree curent:** `ADMIN-2026-v1.22`  
**Worktree istoric:** `ADMIN-2026-academy` pe `2026-12-31-v1.19`  
**Continuare:** citește `ACADEMY-PROJECT-STATUS.md` și verifică Git înainte de reluare.  
**Data actualizării:** 01/01/2027

Produsul de ansamblu se numește **Vantage Lane Chauffeur Programme**.  
**Vantage Academy** este componenta de training profesional și certificare din acest programme.

Acest fișier este indexul. Detaliile stau în documentele 01–22.

## Cum se citesc etichetele

| Etichetă | Înțeles |
|---|---|
| **Verificat** | Observat în repo-ul v1.19, în migrări locale sau în audit read-only |
| **Direcție confirmată** | Acceptată de owner; nu este încă implementare |
| **Propunere** | Recomandare; cere aprobare înainte de cod |
| **Decizie deschisă** | Nu se implementează până la răspunsul owner-ului |
| **Capabilitate viitoare** | Prevăzută, în afara primului release |
| **Phase 1A** | Documentat și/sau prototipat cu date fictive; neimplementat în producție |

## Direcție confirmată

- Primul public: șoferii Vantage Lane existenți.
- Training Academy și reînnoirea anuală sunt **obligatorii și gratuite** pentru șoferii VL existenți.
- Learnerii externi pot cumpăra ulterior training separat.
- Un certificat câștigat rămâne distinct de un abonament activ și de acreditarea operațională.
- Profilarea profesională, assessment-ul Academy și performanța operațională rămân distincte.
- Informația autodeclarată nu este experiență verificată.
- Tarifele cerute de șofer sunt informative. Nu determină automat tarifele contractuale VL sau payout-ul pe booking.
- Marketplace-ul actual de payout pe procent rămâne neschimbat în această fază.
- Academy nu preia compliance, job eligibility, identitatea șoferului sau pricing-ul comercial.
- Canale inițiale: Admin CRM existent + Driver App existent.
- Canale viitoare: portal Academy, learneri externi, parteneri corporate, operatori internaționali, Vantage Omni.

## Direcție arhitecturală acceptată din Phase 0 / 0B

- Modular monolith în Admin-ul existent.
- Aceeași bază Supabase VL NEW.
- Fără repo, backend sau bază separate în primul release.
- Reuse: auth Admin, `DataTableShell`, tokeni `app/globals.css`, chestionarul profesional existent.
- Conținutul de curs se administrează din Admin, fără build mobil pentru lecții noi.

## Domenii de business (Phase 1A — documentate, neimplementate)

### Domain A — Chauffeur Onboarding

| ID | Domeniu |
|---|---|
| A01 | Personal Information |
| A02 | Partner & Company Information |
| A03 | Driver Documents |
| A04 | Vehicle & Documents |
| A05 | Professional Profile |
| A06 | Skills & Qualifications |
| A07 | Working Preferences |
| A08 | Commercial Intelligence & Requested Rates |
| A09 | Professional Integrity Initial Assessment |

A01–A04 rămân în onboarding-ul operațional existent. Phase 1A prototipează A05–A09. A01–A04 apar doar ca placeholder-e de parcurs.

### Domain B — Commercial Standards

| ID | Domeniu |
|---|---|
| B01 | Driver Rate Cards |
| B02 | Hourly & Mileage Rates |
| B03 | Airport & Fixed Transfer Rates |
| B04 | Waiting Time |
| B05 | Cancellation & No-show |
| B06 | Additional Charges |
| B07 | Payment & Invoicing |
| B08 | Commercial Exceptions & Escalation |

Arhitectura comercială viitoare distinge:

1. Chauffeur Requested Rates
2. Vantage Lane Standard Driver Rate Cards
3. Approved Commercial Exceptions
4. Contractually Accepted Rate Cards
5. Actual Booking Payout
6. Customer Pricing

Niciun tarif VL real nu este introdus în Phase 1A. Sistemul actual de payout marketplace pe factor rămâne neschimbat.

### Domain C — Vantage Academy

C01 Brand Values & Philosophy  
C02 Professional Appearance  
C03 Dress Code & Grooming  
C04 Vehicle Preparation  
C05 Vehicle Amenities  
C06 Chauffeur Etiquette  
C07 Communication & Body Language  
C08 Passenger Assistance  
C09 Luggage Handling  
C10 Meet & Greet  
C11 Airport Transfers  
C12 Private Aviation & FBO  
C13 Corporate & Executive Protocol  
C14 VIP & Celebrity Protocol  
C15 Confidentiality & Digital Privacy  
C16 Client Protection & Commercial Integrity  
C17 Security & Situational Awareness  
C18 Driving Comfort & Safety  
C19 Accessibility & Safeguarding  
C20 Waiting Time & No-show  
C21 Payments & Additional Charges  
C22 Driver App & Dispatch  
C23 Complaints & Incident Management  
C24 Lost Property  
C25 Emergency Procedures  

Curriculum-ul de mai sus este catalog propus. Phase 1A nu creează cursuri.

### Domain D — Assessment & Accreditation

- Professional knowledge assessment
- Critical questions
- Randomised question banks
- Examination attempts
- Remedial training
- Future practical assessment
- Internal accreditation
- Digital certificates
- QR verification
- Annual recertification
- Annual diplomas
- Professional specialisations
- Experience badges
- Professional Passport

Assessment-ul inițial de integritate din Phase 1A **nu** este examenul Academy.

### Domain E — Legal & Contractual

Categorii propuse. Nu sunt acorduri juridice finale. Redactarea finală cere review juridic UK.

- Chauffeur Partner Agreement
- Terms & Conditions
- Non-Disclosure Agreement (NDA)
- Non-Solicitation
- Non-Circumvention
- Chauffeur Code of Conduct
- Service Level Agreement
- Chauffeur Standards Manual
- Driver Rate Card Agreement
- Payment Policy
- Cancellation & No-show Policy
- Data Protection & Privacy Notice
- Breaches, Suspension & Termination Policy
- Electronic Signature
- Contract Versioning and Audit Trail

### Domain F — Performance & Quality Management

- Customer Reviews
- Punctuality
- Reliability
- Completed Journeys
- Verified Driving Hours
- Verified Mileage
- Complaints
- Professional Conduct
- Incident Management
- Quality Inspections
- Annual Performance Review
- Preferred Chauffeur
- Rewards & Recognition

### Domain G — Intelligent Matching

- Legal and operational eligibility
- Contractual eligibility
- Vehicle compatibility
- Passenger and luggage capacity
- Professional experience
- Verified qualifications
- Languages
- Specialist accreditation
- Customer service preferences
- Availability
- Verified performance
- Commercial compatibility

Matching-ul **nu** se implementează în Phase 1A. Eligibility operațional rămâne în `driver_job_eligibility`.

### Domain H — External Academy

Capabilități viitoare:

- External individual learners
- Paid professional courses
- Annual subscriptions
- Corporate training
- External accreditation
- International operators
- Vantage Omni integration

## Parcurs de onboarding propus

01 Personal Information  
02 Partner & Company Details  
03 Driver Documents  
04 Vehicle & Documents  
05 Professional Background  
06 Skills & Qualifications  
07 Working Preferences  
08 Your Requested Rates  
09 Professional Integrity  
10 Vantage Lane Commercial Terms Preview  
11 Vantage Academy  
12 Professional Assessment  
13 Partner Agreement & Digital Signature  
14 Banking & Payments  
15 Final Review  
16 Accreditation & Activation  

Phase 1A prototipează interactiv doar 05–09. Celelalte etape apar ca placeholder-e de navigare.

Parcursul trebuie să suporte: progres vizibil, salvare și reluare, navigare înainte/înapoi, întrebări condiționale, reutilizarea informației existente, review înainte de submit, editare înainte de submit, șoferi existenți care completează doar informația lipsă. Submisiile `v1` existente se păstrează.

## Documente

| Fișier | Rol |
|---|---|
| `01-engineering-standards.md` | Rulebook propus |
| `02-system-architecture.md` | Arhitectură sistem |
| `03-domain-boundaries.md` | Ownership domenii |
| `04-database-blueprint.md` | Entități conceptuale + Mermaid |
| `05-frontend-reuse-matrix.md` | Contract de reuse UI |
| `06-existing-questionnaire-audit.md` | Cele 20 de întrebări `v1`, păstrate |
| `07-versioning-and-lifecycle.md` | Cursuri, examene, certificate |
| `08-professional-passport.md` | Pașaport, badge-uri, metrici |
| `09-security-and-permissions.md` | Permisiuni Academy + riscuri moștenite |
| `10-implementation-roadmap.md` | Faze + sincronizare v1.19 după v1.18 |
| `11-business-decisions.md` | Decizii care blochează implementarea |
| `12-professional-profile-v2.md` | Chestionar V2 propus, 30 întrebări |
| `13-questionnaire-v1-v2-mapping.md` | Mapare `v1` → `v2` |
| `14-professional-integrity.md` | Assessment inițial de integritate |
| `15-vip-and-client-protection.md` | Standarde VIP, confidențialitate, aspect |
| `16-profile-scoring-v2-proposal.md` | Scoring V2 separat de `v1` |
| `17-phase-1a-prototype.md` | Prototip izolat, date fictive |
| `18-business-rules-register.md` | Registru `VA-BR-XXX` |

## Ce există deja (verificat, rezumat)

- Admin Next.js App Router, TypeScript strict, API routes, Supabase.
- Chestionar profesional cu 20 de întrebări, versiune `v1`, tabele `chauffeur_*`.
- Prices Admin conține tarife client și factori/bonusuri de payout șofer.
- Job eligibility și compliance sunt domenii operaționale separate. Enforcement rămâne oprit.
- Nu există tabele Academy live. Phase 1B/1B.1 au rute și ecrane Academy locale, oprite în producție.
- Phase 1A rămâne documentație și prototip istoric. Continuarea: `ACADEMY-PROJECT-STATUS.md`.

## Ce nu face Phase 1A

- Nu implementează UI, API, migrări sau SQL de producție.
- Nu sincronizează v1.19 cu v1.18.
- Nu modifică Prices, pricing backend, Driver App, compliance, OCR sau eligibility.
- Nu înregistrează prototipul în navigația de producție.
- Nu face commit, push, merge sau deploy fără aprobare.

## Următorul pas

Citește `ACADEMY-PROJECT-STATUS.md` și verifică Git înainte de reluare. Phase 2A s-a oprit la modelul local, SQL propus și repository dezactivat. Migrările, publish-ul de producție și Driver App rămân neaprobate.
