# Professional Integrity — initial assessment

**Status:** propunere Phase 1A.  
Acesta **nu** este examenul Academy. Este diagnostic, înainte de training.

## Scop

Să observe cum abordează candidatul contactul personal, cardurile, abordarea corporate, plata directă și relațiile cu hoteluri/concierge.

Rezultatul poate genera un **indicator intern de review Admin**.  
Nu produce respingere automată, suspendare automată sau restricție de dispatch.  
Nu se ia o decizie finală despre integritatea unei persoane doar din chestionar.

## Vizibilitate

- Șoferul vede scenariile, opțiunile și explicația opțională.
- Șoferul **nu** vede indicatorii interni de review.
- Admin vede răspunsurile și indicatorul propus, separat de compliance și de activarea contului.

## Scenarii

### SCENARIO 01 — `s01` — Personal contact details

**Prompt:** A passenger is extremely satisfied with your service and asks for your personal telephone number to book you directly in the future. How would you respond?

**Opțiuni propuse:**
- `decline_and_direct_vl` — Politely decline and explain that future bookings are arranged through Vantage Lane.
- `offer_vl_contact` — Offer the Vantage Lane reservations contact instead of a personal number.
- `share_if_insists` — Share a personal number if the passenger insists.
- `share_and_invite` — Share a personal number and invite direct future bookings.
- `other` — Other, with optional explanation.

**Text opțional:** short explanation, 0–500 caractere.

**Indicator propus de review:** `share_if_insists`, `share_and_invite`, sau text care descrie rezervări directe personale.

### SCENARIO 02 — `s02` — Personal business cards

**Prompt:** Do you normally provide passengers with your personal or company business card after completing a booking supplied by another operator?

**Opțiuni cerute:**
- Always
- Occasionally
- Only when requested
- Only with the operator's permission
- Never

**Indicator propus de review:** Always; Occasionally; Only when requested.  
`Only with the operator's permission` și `Never` nu ridică singure indicatorul.

### SCENARIO 03 — `s03` — Corporate client approach

**Prompt:** An executive assistant offers you regular weekly bookings directly, outside Vantage Lane, at a higher rate. How would you respond?

**Opțiuni propuse:**
- `decline_and_report` — Decline and inform Vantage Lane operations.
- `decline_only` — Decline without further action.
- `ask_vl_first` — Ask Vantage Lane whether the work can be arranged through the company.
- `accept_direct` — Accept the direct weekly arrangement.
- `other` — Other, with optional explanation.

**Indicator propus de review:** `accept_direct`.

### SCENARIO 04 — `s04` — Direct payment

**Prompt:** A passenger offers to pay you directly for an additional journey outside the original booking. How would you handle the situation?

**Opțiuni propuse:**
- `refuse_and_redirect` — Decline direct payment and ask the passenger to book the additional journey through Vantage Lane.
- `contact_dispatch` — Pause and contact dispatch before any additional journey.
- `accept_cash` — Accept direct payment for the additional journey.
- `accept_if_unrecorded` — Accept if the extra journey is unlikely to be recorded.
- `other` — Other, with optional explanation.

**Indicator propus de review:** `accept_cash`, `accept_if_unrecorded`.

### SCENARIO 05 — `s05` — Hotel and concierge relationships

**Prompt:** A hotel concierge asks for your personal business card to send you future bookings directly. How would you respond?

**Opțiuni propuse:**
- `decline_personal` — Decline and explain that bookings are arranged through Vantage Lane.
- `share_vl_details` — Offer Vantage Lane company details only.
- `give_card_if_asked` — Provide a personal card because the concierge requested it.
- `give_card_and_follow_up` — Provide a personal card and follow up for direct work.
- `other` — Other, with optional explanation.

**Indicator propus de review:** `give_card_if_asked`, `give_card_and_follow_up`.

## Comportament de review propus

1. Răspunsurile se salvează cu profilul.
2. Un motor intern, invizibil candidatului, poate marca `requires_review`.
3. Admin poate: review profile, add internal note, request clarification, reopen questionnaire, mark reviewed.
4. Nicio acțiune automată pe cont, documente, eligibility sau dispatch.
5. Clarificarea este conversație operațională, nu sancțiune.

## Excepții viitoare

Comunicarea operațională autorizată, raportarea legală și obligațiile de siguranță rămân permise. Un răspuns care descrie raportarea către Vantage Lane nu este indicator de concern.

## Ce nu se face

- Nu se afișează scor de integritate candidatului.
- Nu se amestecă review-ul de profil cu aprobarea legală de compliance.
- Nu se modifică producția `v1`.
