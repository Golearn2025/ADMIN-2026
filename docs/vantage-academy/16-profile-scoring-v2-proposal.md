# Propunere scoring profil V2

**Status:** propunere. Scoring-ul `v1` și scorurile istorice rămân neschimbate.  
Producția `lib/chauffeur-profile/scoring/v1.ts` nu se modifică.

## Principiu

Nu există un scor unic opac care să decidă accesul la joburi.

Rămân independente:

1. Self-declared experience
2. Verified qualifications
3. Academy knowledge
4. Operational reliability
5. Customer satisfaction
6. Commercial preferences
7. Initial integrity review

## Ce se păstrează din v1

- Greutățile și codurile `v1` rămân pentru istoricul existent.
- Notele `v1` rămân: self-declared; nu sunt performanță verificată; nu se folosesc la excludere sau alocare.
- `commercial_profile` măsoară completitudinea, nu nivelul tarifelor.

## Factori V2 propuși

| Factor | Sursă | Scop | Ce nu face |
|---|---|---|---|
| `experience_driving` | Q01 autodeclarat | Context profesional | Nu verifică anii |
| `experience_private_hire` | Q02 autodeclarat | Context private hire | Nu verifică licența |
| `experience_luxury` | Q03 / `q01` | Continuitate cu `v1` experience | Nu este years of service VL |
| `industry_background` | Q05 | Semnal de ospitalitate / aviație / corporate | Nu dovedește angajatorul |
| `clientele_declared` | Q06 | Compatibilitate de profil | Nu publică tipul de client ca fapt verificat |
| `specialisations_declared` | Q07 | Potrivire de servicii | Nu este acreditare |
| `qualifications_declared` | Q08 | Inventar autodeclarat | Nu este verified qualification |
| `qualifications_verified` | dovezi viitoare | Singura sursă pentru verified | Phase 1A nu verifică |
| `languages` | Q09 | Capacitate de comunicare | Nu este test lingvistic |
| `service_style` | Q10 | Potrivire de stil | Nu este rating client |
| `london_knowledge` | Q11 | Cunoaștere declarată | Nu este GPS |
| `airport_fbo_knowledge` | Q12 | Cunoaștere declarată pe locație | Nu este badge Academy |
| `passenger_services` | Q13 | Servicii declarate | Nu este training |
| `corporate_ea_experience` | Q14 | Context corporate | Nu dovedește contracte |
| `delegation_experience` | Q15 | Context multi-vehicle | Nu este autorizare de convoi |
| `written_service_view` | Q16 | Review uman | **Nu** se punctează după 40 de caractere |
| `operational_preferences` | Q17–Q23 | Intelligence operațional | Nu este availability live |
| `commercial_profile_completeness` | Q24–Q27 | Cât de complet e profilul comercial | **Nu** penalizează tarifele mai mari |
| `motivation` | Q28 | Review uman / Academy planning | Nu este scor de acces |
| `interests_optional` | Q29 | Conversație opțională | **Nu** influențează scoring sau eligibility |
| `desired_specialisations` | Q30 | Planificare cursuri | Nu emite specializare |
| `integrity_review_flag` | S01–S05 | Indicator intern Admin | Nu respinge, nu suspendă, nu blochează dispatch |
| `academy_knowledge` | examene viitoare | Competență de training | Separat de profil |
| `operational_reliability` | bookings / punctualitate | Performanță | Separat de profil |
| `customer_satisfaction` | ratinguri agregate | Calitate | Fără comentarii publice |

## Reguli explicite

- Un răspuns scris nu primește puncte doar pentru că depășește 40 de caractere.
- Tarifele cerute mai mari nu scad niciun scor.
- Hobby-urile omise sau neobișnuite nu scad niciun scor.
- `no_experience` este un răspuns valid, nu o penalizare morală.
- Indicatorul de integritate este review, nu verdict.
- Eligibility rămâne în sistemul operațional existent.

## Vizibilitate propusă

- Admin poate vedea factorii independenți.
- Șoferul vede progresul de completare, nu indicatorii interni de integritate.
- Passport-ul viitor nu publică un scor unic de acces.

## Decizii deschise

- Dacă vreun factor V2 devine vizibil în Admin la release 1.
- Dacă scoring-ul `v1` rămâne pe pagina de intelligence.
- Formula exactă, dacă owner-ul cere totuși agregate. Fără formulă aprobată nu se implementează calcul.
