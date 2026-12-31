# Audit chestionar profesional existent

**Verificat** pe v1.19. Întrebările `v1` **nu se modifică**.  
Submisiile și versiunea `v1` se păstrează.  
Propunerea V2 stă în `12-professional-profile-v2.md` și `13-questionnaire-v1-v2-mapping.md`.

SSOT întrebări: `lib/chauffeur-profile/questionnaire/questions.ts`  
Versiune: `QUESTIONNAIRE_VERSION = "v1"` în `types.ts`  
Validare: `validation.ts`  
Scoring: `lib/chauffeur-profile/scoring/v1.ts`  
UI public: `components/driver-profile/QuestionnaireWizard.tsx`  
Admin: `DriverIntelligenceTab`, `/chauffeur-intelligence/[driverId]`

Phase 0 a confirmat în producție: versiune activă `v1`, schema `{phase:2, questions:20}`. Testele locale `test:driver-profile` au trecut 27/27 pe store memory. Asta nu verifică UI-ul live.

## Acces și lifecycle (verificat)

- Host: `profile.vantage-lane.com` (`PUBLIC_PROFILE_SHARE_URL`).
- Start: email de driver existent, un singur match (`service.ts`).
- Statusuri permise: `draft`, `pending_approval`, `pending_review`, `approved` (`eligibility.ts`).
- Blocate: `suspended`, `inactive`.
- Draft permis incomplet; submit cere toate cele 20 complete.
- Reopen Admin creează ciclu nou; istoricul rămâne.
- Tarifele se stochează în pence în answers; UI introduce lire (`RatesEditor.tsx`, `formatGbpFromPence`).

## Mapare DB (verificat)

| Date | Obiect |
|---|---|
| Versiune | `chauffeur_questionnaire_versions` |
| Header | `chauffeur_profiles` |
| Ciclu | `chauffeur_submission_cycles` |
| Draft | `chauffeur_questionnaire_drafts.answers` jsonb |
| Submit imuabil | `chauffeur_submissions.answers` jsonb |
| Limbi | `chauffeur_profile_languages` |
| Rating locații | `chauffeur_profile_location_scores` |
| Tarife cerute | `chauffeur_commercial_rates` (`amount_gbp`, `rate_type`, `vehicle_category_id`) |
| Scoruri | `chauffeur_internal_scores`, `chauffeur_score_versions` |
| Audit | `chauffeur_profile_audit` |

Proiecțiile se rescriu pe submission (`store/supabase.ts` delete+insert). Snapshot-ul jsonb din `chauffeur_submissions` rămâne istoricul.

## Reguli comune de validare

- `single`: o valoare din options.
- `multiple`: cel puțin una; `other` cere text; `exclusive` (`none`) rămâne singură.
- `max_three`: 1–3 valori.
- `languages`: cel puțin una; proficiency obligatoriu; `other` cere `customName`.
- `ratings`: toate categoriile 1–5.
- `text`: 20–1500 caractere.
- `location`: town + district UK; postcodul complet se scurtează.
- `rates`: `vatRegistered` obligatoriu; `industry` e suficient; `own` cere cel puțin un tarif > 0 pe o categorie aleasă.
- `ranking`: exact 3 id-uri distincte.
- Submit respinge versiune diferită de `v1`.

Câmpurile nu sunt „opționale” la submit: `isQuestionComplete` le cere pe toate. Draft-ul poate fi parțial.

## Cele 20 de întrebări

### Q01 — single — KEEP
**Prompt:** How many years of professional chauffeuring experience do you have?  
**Opțiuni:** Less than 1 year; 1–2 years; 3–4 years; 5–9 years; 10–14 years; 15+ years.  
**Scoring:** `EXPERIENCE_POINTS` 20/35/50/70/85/100 → scor `experience`.  
**Admin:** `experienceLabel` în preview.

### Q02 — multiple — KEEP
**Prompt:** Which chauffeur companies or platforms have you worked with?  
**Opțiuni:** Blacklane, Wheely, Addison Lee, Carey, Tristar, iChauffeur, Drivania, GroundScope, Talixo, Sixt Ride, Uber Executive / Lux, Other — please specify, None of the above (exclusive).

### Q03 — multiple — KEEP
**Prompt:** Which types of clients have you previously served?  
**Hint:** Do not include individual client identities.  
**Opțiuni:** Corporate Executives, High-Net-Worth Individuals, Ultra-High-Net-Worth Individuals, Royal Families, Diplomats & Government Officials, Celebrities & Public Figures, Professional Athletes, Private Aviation Passengers, Luxury Hotel Guests, Private Families, International Business Delegations, Other — please specify.  
**Scoring:** intră în vip/corporate/aviation/events.

### Q04 — max_three — KEEP
**Prompt:** Which services would you consider your strongest areas of expertise?  
**Opțiuni:** Airport Transfers, Private Aviation & FBO Services, Financial Roadshows, Corporate Travel, Personal Chauffeuring, Hourly & Full-Day Hire, Weddings, VIP & Red Carpet Events, Sporting Events, Sightseeing Tours, Multi-Day Assignments, International Travel, Luxury Shopping, Hotel Chauffeur Services, VIP Convoys & Delegations.

### Q05 — languages — KEEP
**Prompt:** Which languages do you speak, and what is your level of proficiency?  
**Proficiency:** Basic, Conversational, Professional, Fluent, Native.  
**Limbi:** `languages.ts` (en, ro, pl, ar, …, other).  
**DB:** `chauffeur_profile_languages`.  
**Scoring:** `languageScore`.

### Q06 — multiple — REQUIRES BUSINESS DECISION pentru Academy
**Prompt:** Which professional qualifications or additional training do you hold?  
**Opțiuni:** Advanced Driving, Defensive Driving, Security & Protective Driving, Close Protection, First Aid, Professional Chauffeur Training, Luxury Hospitality Training, Etiquette & Protocol Training, Disability Awareness, Safeguarding Training, Customer Service Training, Other, None.  
**Limitare:** autodeclarat. Nu este certificat Academy.  
**KEEP** ca profil; **nu** trata ca acreditare.

### Q07 — max_three — KEEP
**Prompt:** How would you describe your natural style of service?  
**Opțiuni:** Quiet & Discreet, Formal & Traditional, Warm & Welcoming, Conversational & Engaging, Proactive & Attentive, Calm & Reassuring, Friendly & Approachable, Adaptable to Client Preferences.

### Q08 — ratings — KEEP
**Prompt:** How familiar are you with the following locations and environments?  
**Scală:** 1 Limited … 5 Expert.  
**Categorii:** Central London, Luxury Hotels, Private Members’ Clubs, Fine Dining Restaurants, Luxury Shopping Districts, Commercial Airports, Private Aviation Terminals & FBOs, Financial & Business Districts, Sporting & Entertainment Venues, Tourist Attractions & Landmarks, Luxury Countryside Destinations.  
**DB:** `chauffeur_profile_location_scores`.  
**Scoring:** `london_knowledge` = media ratingurilor.

### Q09 — multiple — KEEP
**Prompt:** Which additional services are you comfortable providing?  
**Opțiuni:** Personalised Meet & Greet, Umbrella Assistance, Shopping & Luggage Assistance, Restaurant & Local Recommendations, Assistance for Elderly Passengers, Assistance for Passengers with Reduced Mobility, Travelling with Pets, Family & Children Assistance, Personal Errands, Special Occasion Arrangements, Coordination with Personal Assistants, Coordination with Security Teams, Multi-Vehicle Coordination, Bespoke Client Requests.

### Q10 — text — KEEP
**Prompt:** What do you believe distinguishes an exceptional chauffeur from a good chauffeur?  
**Validare:** 20–1500. Hint: fără date identificabile de client.  
**Scoring:** +12 la `service_expertise` dacă text ≥ 40.

### Q11 — location — KEEP
**Prompt:** Where do you normally start your working day?  
**Câmpuri:** town, postcode district.  
**Admin:** `locationLabel`.  
**Privacy:** district, nu adresă completă de domiciliu.

### Q12 — multiple — KEEP
**Prompt:** How do you currently receive most of your chauffeur bookings?  
**Opțiuni:** Chauffeur Companies, Chauffeur Booking Platforms, Private Clients, Corporate Contracts, Luxury Hotels, Concierge Companies, Travel Agencies, Private Aviation Companies, Event Management Companies, Other Chauffeurs & Referrals, WhatsApp & Driver Groups, My Own Chauffeur Business, Other.

### Q13 — max_three — KEEP
**Prompt:** What are the most common reasons you decline a booking?  
**Opțiuni:** Insufficient Fare, Excessive Empty Mileage, Unfavourable Collection Location, Unfavourable Destination, Short Notice, Long Waiting Times, Delayed Payments, Unclear Booking Information, Existing Commitments, Unfavourable Cancellation Terms, Poor Communication from Dispatch, Excessive Journey Duration, Unpredictable Finishing Time, Other.

### Q14 — single — KEEP
**Prompt:** How much notice do you normally require to accept a booking?  
**Opțiuni:** Immediately, subject to availability; 30 minutes; 1 hour; 2–3 hours; 6 hours; 12 hours; 24 hours; 48 hours or more.

### Q15 — multiple — KEEP
**Prompt:** Which types of assignments are you willing to undertake?  
**Opțiuni:** Early Morning Collections, Overnight Assignments, Weekend Bookings, Bank Holidays, Christmas & New Year, Last-Minute Bookings, Long-Distance Transfers, Overnight Stays Outside London, Multi-Day Assignments, International Assignments, Dedicated Hotel Assignments, Recurring Private Client Assignments, Long-Term Corporate Assignments, Standby & On-Call Services, Extended Assignments with a Flexible Finish Time.

### Q16 — single — KEEP
**Prompt:** How far are you normally willing to travel without a passenger to reach a collection point?  
**Opțiuni:** Up to 5/10/15/20/30/50 miles, More than 50 miles, Depends on the booking value.  
**Scoring:** `operational_flexibility`.

### Q17 — rates — KEEP + REQUIRES BUSINESS DECISION pentru usage
**Prompt:** What are your preferred rates for the following assignments?  
**Supporting text:** industry rates sau tarife proprii GBP, fără VAT unde e cazul; acceptarea industry rates nu obligă la job.  
**Logică:** `ratePreference` `industry` | `own`; `vehicleCategoryIds`; `ratesByCategory`; `vatRegistered`.  
Dacă `hourly_rate` e setat, UI poate precompleta additional hour / half day / full day (`RatesEditor.tsx`).  
**Categorii vehicul:** executive, luxury, elite, suv, elite_suv, mpv, sprinter, jet (`vehicle-categories.ts`).

**Cele 14 câmpuri:**

| id | Label | Unitate |
|---|---|---|
| `heathrow_central_london` | Heathrow – Central London | gbp |
| `gatwick_central_london` | Gatwick – Central London | gbp |
| `stansted_central_london` | Stansted – Central London | gbp |
| `luton_central_london` | Luton – Central London | gbp |
| `london_city_central_london` | London City – Central London | gbp |
| `farnborough_central_london` | Farnborough – Central London | gbp |
| `biggin_hill_central_london` | Biggin Hill – Central London | gbp |
| `minimum_local_transfer` | Minimum Local Transfer | gbp |
| `hourly_rate` | Hourly Rate | gbp_per_hour |
| `half_day_5_hours` | Half Day – 5 Hours | gbp |
| `full_day_10_hours` | Full Day – 10 Hours | gbp |
| `additional_hour` | Additional Hour | gbp_per_hour |
| `additional_mileage` | Additional Mileage | gbp_per_mile |
| `overnight_allowance` | Overnight Allowance | gbp |

**Regulă confirmată Phase 0B:** aceste tarife nu determină payout VL.  
**Scoring:** tarifele mai mari nu scad scorul; `commercial_profile` măsoară completitudinea.  
**Admin:** preview Heathrow luxury / Industry rates.

### Q18 — multiple — KEEP
**Prompt:** Under which circumstances would you consider accepting a preferential rate?  
**Opțiuni:** Guaranteed Monthly Booking Volume, Regular Corporate Contracts, Return Journeys Towards Home, Collections Near My Current Location, Consecutive Bookings, Filling Gaps Between Existing Bookings, Long-Term Dedicated Assignments, Off-Peak Hours, Advance Bookings, Same-Day Payments, Weekly Payments, Multi-Day Assignments, Fixed Rates Only, Other.

### Q19 — single — KEEP
**Prompt:** How many assignments would you ideally like to receive from Vantage Lane each week?  
**Opțiuni:** 1–3, 4–7, 8–12, 13–20, 21–30, More than 30, As many as possible, subject to availability.

### Q20 — ranking — KEEP
**Prompt:** What matters most to you when choosing a chauffeur company to work with?  
**Hint:** Select and rank exactly three priorities.  
**Opțiuni:** Competitive Rates, Fast Payments, Consistent Booking Volume, Premium Clientele, Flexible Working Hours, Fair Cancellation Compensation, Professional Communication, Long-Term Partnerships, Reduced Empty Mileage, Advance Booking Visibility, Transparent Pricing, Fair Booking Allocation, Professional Development, Recognition & Rewards, Dedicated Operational Support, Mutual Respect & Appreciation.

## Scoring v1 (verificat)

Greutăți overall: vip_uhnw 0.18, private_aviation 0.12, corporate_travel 0.14, luxury_hospitality 0.12, events_delegations 0.10, london_knowledge 0.14, service_expertise 0.12, operational_flexibility 0.08.  
Note din cod: self-declared; nu sunt performanță verificată; nu se folosesc la excludere sau alocare.

**KEEP** pentru intelligence.  
**REMOVE din Academy gating.**  
**REQUIRES BUSINESS DECISION** dacă scorurile rămân vizibile în passport.

## Vizibilitate Admin (verificat)

- Tab Intelligence pe driver: status, ciclu, submissions, scor overall, ReviewPanel, reopen.
- Pagină listă `/chauffeur-intelligence` există, dar ruta listă redirectează la `/drivers`.
- API: `app/api/admin/chauffeur-intelligence/**`, `requireAdminAccess`.

## Limitări existente

- Doar driveri VL cu email unic; learner extern exclus.
- Driver App nu deschide chestionarul.
- Acoperire mică (Phase 0: 5 profiluri / 140 șoferi).
- `database.types.ts` din v1.19 nu include `chauffeur_*`.
- Q6 nu dovedește training.
- Q17 poate fi confundat cu rate card VL.
- Lista intelligence nu folosește `DataTableShell`.

## Evaluare sintetică

| Element | Acțiune |
|---|---|
| Q01–Q05, Q07–Q16, Q18–Q20 | KEEP |
| Q06 | KEEP ca profil; BUSINESS DECISION pentru legătura cu certificate Academy |
| Q17 | KEEP ca requested rates; BUSINESS DECISION doar pentru rapoarte intelligence |
| Scoring v1 | KEEP intern; nu gata de eligibility |
| Tabele `chauffeur_*` | KEEP; nu duplica |
| Întrebările în sine | Neschimbate |
| Istoric submissions | Păstrat obligatoriu |
