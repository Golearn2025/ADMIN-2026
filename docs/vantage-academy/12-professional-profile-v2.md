# Professional Profile V2 — chestionar propus

**Status:** propunere Phase 1A. Nu este publicat. `v1` rămâne versiunea live.  
**SSOT actual:** `lib/chauffeur-profile/questionnaire/questions.ts`, `QUESTIONNAIRE_VERSION = "v1"`.  
**Mapare:** `13-questionnaire-v1-v2-mapping.md`.

Chestionarul V2 pornește de la cele 20 de întrebări existente. Nu le aruncă și nu rescrie implementarea `v1`.

Identificatorii stabili `q01`–`q20` se păstrează acolo unde sensul rămâne același. Întrebările noi primesc identificatori noi. Numerotarea `Q01`–`Q30` este de prezentare V2.

Limbajul de interfață pentru șofer este engleza britanică profesională.

## Principii

- Nu se cer identități de pasageri și nici nume confidențiale de clienți.
- Se distinge lipsa de experiență de mai puțin de un an.
- Tarifele cerute se colectează înainte de afișarea termenilor comerciali VL.
- Tarifele cerute sunt informative.
- Disponibilitatea săptămânală descrie preferințe uzuale. Nu este disponibilitate în timp real și nu este un program obligatoriu.
- Hobby-urile sunt opționale și nu influențează scoring-ul profesional sau eligibility.
- Calificările pot avea câmpuri de dovadă opționale. Prototipul nu încarcă fișiere.
- Draft-ul incomplet este permis. Submit-ul cere secțiunile obligatorii ale versiunii propuse.

## Experiență — scale comună

Pentru Q01, Q02 și Q03:

| id | Label |
|---|---|
| `no_experience` | No previous experience |
| `less_than_1` | Less than 1 year |
| `years_1_2` | 1–2 years |
| `years_3_4` | 3–4 years |
| `years_5_9` | 5–9 years |
| `years_10_14` | 10–14 years |
| `years_15_plus` | 15+ years |

`v1` Q01 nu avea `no_experience`. Maparea păstrează răspunsul `v1` pe Q03 Luxury chauffeuring experience, fără a inventa experiență de driving sau private hire.

## SECTION 01 — Professional Background

### Q01 — `q21` — Professional driving experience — NEW
**Prompt:** How many years of professional driving experience do you have?  
**Tip:** single.  
**Notă:** include conducere profesională în afara chauffeur-ului de lux, de exemplu private hire sau transport de pasageri.

### Q02 — `q22` — Private hire experience — NEW
**Prompt:** How many years of private hire experience do you have?  
**Tip:** single.

### Q03 — `q01` — Luxury chauffeuring experience — KEEP + EXTEND
**Prompt:** How many years of luxury chauffeuring experience do you have?  
**Tip:** single.  
**Schimbare:** prompt redenumit; opțiune nouă `no_experience`. Identificatorul `q01` rămâne.

### Q04 — `q02` — Previous chauffeur companies and platforms — KEEP
**Prompt:** Which chauffeur companies or platforms have you worked with?  
**Tip:** multiple. Opțiunile `v1` se păstrează, inclusiv `other` și `none`.

### Q05 — `q23` — Previous professional industries — NEW
**Prompt:** In which professional industries have you previously worked?  
**Tip:** multiple.  
**Opțiuni propuse:** Luxury hospitality; Five-star hotels; Private aviation; Concierge services; Luxury retail; Executive protection; Corporate customer service; Tourism and travel; Other; None of the above.  
**Hint:** Do not include employer names that would identify a private client.

### Q06 — `q03` — Types of clients previously served — KEEP
**Prompt:** Which types of clients have you previously served?  
**Hint:** Do not include individual client identities.  
**Tip:** multiple. Opțiunile `v1` se păstrează.

### Q07 — `q04` — Strongest professional service specialisations — KEEP
**Prompt:** Which services would you consider your strongest areas of expertise?  
**Tip:** max_three. Opțiunile `v1` se păstrează.

### Q08 — `q06` — Professional qualifications and previous training — KEEP + EXTEND
**Prompt:** Which professional qualifications or additional training do you hold?  
**Tip:** multiple.  
**Extensie propusă, opțională, per calificare selectată:**
- Qualification name
- Issuing organisation
- Issue date
- Expiry date where applicable
- Evidence upload — placeholder; fără upload real în prototip
- Verification status — doar Admin, valori propuse: `not_provided`, `pending_review`, `verified`, `rejected`

Autodeclararea nu este verificare.

## SECTION 02 — Professional Skills

### Q09 — `q05` — Languages and proficiency — KEEP
**Prompt:** Which languages do you speak, and what is your level of proficiency?  
**Proficiency:** Basic, Conversational, Professional, Fluent, Native.  
Reutilizează `languages.ts`.

### Q10 — `q07` — Natural service and communication style — KEEP
**Prompt:** How would you describe your natural style of service?  
**Tip:** max_three.  
**Opțiuni păstrate:** Quiet & Discreet; Formal & Traditional; Warm & Welcoming; Conversational & Engaging; Proactive & Attentive; Calm & Reassuring; Friendly & Approachable; Adaptable to Client Preferences.  
`Friendly & Approachable` rămâne, pentru că era util în `v1`.

### Q11 — `q08` — London location knowledge — KEEP + NARROW
**Prompt:** How familiar are you with the following London locations and environments?  
**Scală:** 1 Limited … 5 Expert.  
Categoriile de aeroport și FBO trec în Q12. Rămân: Central London, Luxury Hotels, Private Members’ Clubs, Fine Dining, Luxury Shopping, Financial Districts, Sporting & Entertainment, Tourist Landmarks, Luxury Countryside.

### Q12 — `q24` — Airport and private aviation knowledge — NEW
**Prompt:** How familiar are you with each of the following airports and FBOs?  
**UI mobil:** listă expandabilă, un aeroport pe rând, nu o matrice lată.  
**Niveluri:** No previous experience; Limited; Basic; Good; Advanced; Expert.  
**Locații inițiale:** Heathrow Terminal 2; Heathrow Terminal 3; Heathrow Terminal 4; Heathrow Terminal 5; Gatwick North; Gatwick South; London City; Luton; Stansted; Farnborough; Biggin Hill; Northolt; Other airports and FBOs.  
`Other` cere text scurt, fără date de zbor sau pasager.

### Q13 — `q09` — Additional passenger services — KEEP
**Prompt:** Which additional services are you comfortable providing?  
Opțiunile `v1` se păstrează.

### Q14 — `q25` — Corporate and EA/PA experience — NEW
**Prompt:** What is your experience of working with corporate clients and Executive or Personal Assistants?  
**Tip:** single + text opțional.  
**Opțiuni:** No previous experience; Occasional assignments; Regular corporate work; Dedicated EA/PA coordination.  
**Condițional:** textul apare dacă experiența nu este `no_experience`.

### Q15 — `q26` — Multi-vehicle coordination and delegations — NEW
**Prompt:** Have you coordinated multi-vehicle movements or VIP delegations?  
**Tip:** single.  
**Opțiuni:** No previous experience; Assisted as part of a team; Led a small movement; Regular delegation work.  
Separat de bifa `multi_vehicle` din Q13, care rămâne un serviciu declarat.

### Q16 — `q10` — What distinguishes an exceptional chauffeur — KEEP
**Prompt:** What do you believe distinguishes an exceptional chauffeur from a good chauffeur?  
**Validare propusă:** 20–1500 caractere.  
Scoring-ul V2 **nu** acordă puncte doar pentru lungime peste 40 de caractere.

## SECTION 03 — Operational Preferences

### Q17 — `q11` — Normal working starting location — KEEP
Town + postcode district. Postcodul complet se scurtează.

### Q18 — `q27` — Typical weekly availability — NEW
**Prompt:** Which days and periods are you usually available for chauffeur assignments?  
**Zile:** Monday–Sunday.  
**Perioade:** Early morning; Daytime; Evening; Night.  
**Control:** selecție pe mai multe zile; acțiuni rapide `Weekdays`, `Weekends`, `Flexible — any day and period`.  
Text obligatoriu în UI: *This describes your usual working preferences. It is not guaranteed real-time availability and it is not a mandatory working schedule.*

### Q19 — `q15` — Accepted assignment types — KEEP
Opțiunile `v1` se păstrează.

### Q20 — `q14` — Required advance notice — KEEP

### Q21 — `q16` — Acceptable empty mileage — KEEP

### Q22 — `q12` — Current sources of bookings — KEEP

### Q23 — `q13` — Reasons for declining bookings — KEEP

## SECTION 04 — Commercial Intelligence

Această secțiune se completează **înainte** de preview-ul termenilor comerciali VL.

Banner obligatoriu:

> Your requested rates are informational. They help Vantage Lane understand market expectations. They do not establish an agreed payment rate, a contract, or a booking payout.

### Q24 — `q17` — Chauffeur requested rates — KEEP + EXTEND
Reutilizează conceptele `RatesEditor`:
- `ratePreference`: `operator` (echivalent `industry` din `v1`) sau `own`
- `vehicleCategoryIds`
- `ratesByCategory` în pence
- `vatRegistered`
- se afișează doar categoriile alese
- nu se cere fiecare preț
- dacă `hourly_rate` este setat, se pot precompleta additional hour / half day / full day, ca în editorul existent
- GBP la afișare; pence în modelul de date

**Cele 14 câmpuri `v1` se păstrează.**

**Câmpuri suplimentare propuse, opționale, grupate în secțiuni expandabile:**

| Grup | Câmpuri |
|---|---|
| Airport & fixed transfers | cele 7 transferuri `v1` |
| Hourly & daily | hourly, half day, full day, additional hour, minimum hourly booking |
| Mileage & local | minimum local transfer, additional mileage, standard rate per mile, empty return mileage |
| Waiting & extras | waiting time per hour, additional stops |
| Surcharges | early morning, night, bank holiday, Christmas & New Year |
| Overnight & cancellation | overnight allowance, overnight accommodation, cancellation expectations, no-show expectations |

Cancellation și no-show pot fi text scurt sau sumă, după decizie. Prototipul le tratează ca text opțional, fără tarif VL.

`ratePreference = operator` înseamnă că șoferul lucrează de regulă cu tarifele operatorului. Nu obligă la job și nu setează rate card-ul VL.

### Q25 — `q18` — Circumstances for preferential rates — KEEP
### Q26 — `q19` — Desired weekly booking volume — KEEP
### Q27 — `q20` — Priorities when choosing a chauffeur company — KEEP

## SECTION 05 — Personal & Professional Development

### Q28 — `q28` — Motivation for joining Vantage Lane — NEW
**Prompt:** Why do you wish to join the Vantage Lane Chauffeur Programme?  
**Tip:** text, 20–1500. Fără date de client.

### Q29 — `q29` — Personal interests and hobbies — NEW, OPTIONAL
**Prompt:** Which personal interests would you be comfortable discussing with passengers, if appropriate?  
**Opțiuni exemplu:** Football; Golf; Tennis; Formula 1; Music; Art; Technology; Business; Travel; Other interests.  
Nu se colectează informații personale sensibile fără legătură cu serviciul. Omiterea nu penalizează.

### Q30 — `q30` — Desired future professional specialisations — NEW
**Prompt:** Which professional specialisations would you like to develop further?  
**Tip:** multiple, max 3 recomandat.  
Folosire propusă: planificarea cursurilor Academy. Nu este acreditare.

## Integritate

Cele cinci scenarii **nu** fac parte din cele 30 de întrebări de profil. Vezi `14-professional-integrity.md`.

## Reutilizare informație existentă

- Șofer nou: parcurs gol, cu date personale placeholder din mock.
- Șofer existent cu `v1` parțial: câmpurile mapabile se precompletează; lipsurile rămân de completat.
- Submisiile `v1` imuabile nu se rescriu.

## Ce nu se face în Phase 1A

- Nu se publică `v2` în producție.
- Nu se modifică `questions.ts`, scoring-ul `v1` sau tabelele `chauffeur_*`.
- Nu se leagă profilul de eligibility.
