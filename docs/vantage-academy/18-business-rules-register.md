# Registru de reguli de business

Convenție: `VA-BR-XXX`.  
Statusuri: **Confirmat** · **Propunere** · **Așteaptă owner**.  
Implementation status Phase 1A: `documented` · `prototyped` · `not_implemented`.

## Reguli confirmate

### VA-BR-001
- **Domain:** Programme
- **Description:** Produsul de ansamblu este Vantage Lane Chauffeur Programme. Vantage Academy este componenta de training și certificare.
- **Business purpose:** Clarifică ierarhia de produs.
- **Status:** Confirmat
- **Source of truth:** owner Phase 1A
- **Implementation status:** documented
- **Future test requirements:** documentația și UI folosesc denumirile corecte.

### VA-BR-002
- **Domain:** Academy
- **Description:** Șoferii VL existenți primesc training Academy și reînnoire anuală obligatorii, gratuit.
- **Business purpose:** Standard profesional comun, fără taxă pentru flota existentă.
- **Status:** Confirmat
- **Source of truth:** owner Phase 1A
- **Implementation status:** documented
- **Future test requirements:** entitlement VL nu cere plată; learnerul extern este separat.

### VA-BR-003
- **Domain:** Certification
- **Description:** Un certificat câștigat rămâne distinct de un abonament activ și de acreditarea operațională.
- **Business purpose:** Evită confuzia dintre plată, completion și status operațional.
- **Status:** Confirmat
- **Source of truth:** Phase 0B + Phase 1A
- **Implementation status:** documented
- **Future test requirements:** revocarea abonamentului nu șterge certificatul; certificatul nu activează eligibility.

### VA-BR-004
- **Domain:** Profile
- **Description:** Informația autodeclarată nu este experiență verificată.
- **Business purpose:** Protejează matching-ul și passport-ul de declarații neverificate.
- **Status:** Confirmat
- **Source of truth:** Phase 0 / 1A
- **Implementation status:** documented
- **Future test requirements:** badge-urile de experiență nu se emit doar din chestionar.

### VA-BR-005
- **Domain:** Commercial
- **Description:** Tarifele cerute de șofer sunt informative și nu determină automat tarifele contractuale VL sau payout-ul pe booking.
- **Business purpose:** Separă intelligence-ul de piață de remunerarea contractuală.
- **Status:** Confirmat
- **Source of truth:** Phase 0B + Q17/Q24
- **Implementation status:** documented + prototyped (banner)
- **Future test requirements:** niciun write din requested rates către Prices sau ILF.

### VA-BR-006
- **Domain:** Commercial
- **Description:** Arhitectura comercială distinge requested rates, VL standard rate cards, approved exceptions, accepted rate cards, actual booking payout și customer pricing.
- **Business purpose:** Evită un singur „tarif” ambiguu.
- **Status:** Confirmat ca distincție; obiectele VL rate card rămân de proiectat
- **Source of truth:** Phase 1A
- **Implementation status:** documented
- **Future test requirements:** fiecare sumă afișată are un tip comercial explicit.

### VA-BR-007
- **Domain:** Payout
- **Description:** Sistemul actual de payout marketplace pe procent/factor rămâne neschimbat în Phase 1A.
- **Business purpose:** Nu amestecă prototipul Academy cu remunerarea live.
- **Status:** Confirmat
- **Source of truth:** owner Phase 1A
- **Implementation status:** documented; producția neatinsă
- **Future test requirements:** diff-ul Phase 1A nu atinge Prices, ILF sau Driver Tiers.

### VA-BR-008
- **Domain:** Profile
- **Description:** Submisiile și versiunea `v1` se păstrează.
- **Business purpose:** Istoric imuabil.
- **Status:** Confirmat
- **Source of truth:** Phase 0B
- **Implementation status:** documented
- **Future test requirements:** migrarea V2 nu șterge `chauffeur_submissions` v1.

### VA-BR-009
- **Domain:** Integrity
- **Description:** Assessment-ul inițial de integritate nu produce respingere, suspendare sau restricție de dispatch automată.
- **Business purpose:** Review uman, nu verdict automat.
- **Status:** Confirmat ca principiu Phase 1A
- **Source of truth:** owner Phase 1A
- **Implementation status:** documented + prototyped
- **Future test requirements:** un flag `requires_review` nu schimbă statusul de cont.

### VA-BR-010
- **Domain:** Scoring
- **Description:** Hobby-urile opționale nu influențează negativ scoring-ul profesional sau eligibility.
- **Business purpose:** Evită discriminarea pe interese personale.
- **Status:** Confirmat
- **Source of truth:** owner Phase 1A
- **Implementation status:** documented + prototyped
- **Future test requirements:** omiterea Q29 nu schimbă completion-ul obligatoriu și niciun scor.

### VA-BR-011
- **Domain:** Commercial
- **Description:** Tarifele cerute mai mari nu se penalizează.
- **Business purpose:** Profilul comercial măsoară așteptări, nu loialitate de preț.
- **Status:** Confirmat
- **Source of truth:** scoring v1 + Phase 1A
- **Implementation status:** documented
- **Future test requirements:** două profiluri identice, tarife diferite, același scor de completitudine.

### VA-BR-012
- **Domain:** Privacy
- **Description:** Nu se cer identități de pasageri sau nume confidențiale de clienți.
- **Business purpose:** Confidențialitate.
- **Status:** Confirmat
- **Source of truth:** chestionar v1 + Phase 1A
- **Implementation status:** documented + prototyped
- **Future test requirements:** validarea respinge câmpuri de identitate client dacă apar.

## Propuneri

### VA-BR-013
- **Domain:** Profile V2
- **Description:** Chestionarul V2 are aproximativ 30 de întrebări în cinci secțiuni, plus integritatea separată.
- **Business purpose:** Profil mai precis, fără a pierde `v1`.
- **Status:** Propunere
- **Source of truth:** `12-professional-profile-v2.md`
- **Implementation status:** documented + prototyped
- **Future test requirements:** mapping v1→v2 pe identificatori stabili.

### VA-BR-014
- **Domain:** Profile V2
- **Description:** Experiența distinge `no_experience` de `less_than_1`.
- **Business purpose:** Evită supra-declararea.
- **Status:** Propunere
- **Source of truth:** Phase 1A
- **Implementation status:** prototyped
- **Future test requirements:** ambele valori sunt valide și distincte.

### VA-BR-015
- **Domain:** Operations
- **Description:** Disponibilitatea săptămânală este preferință uzuală, nu availability live și nu program obligatoriu.
- **Business purpose:** Evită interpretarea greșită în dispatch.
- **Status:** Propunere
- **Source of truth:** Phase 1A
- **Implementation status:** prototyped
- **Future test requirements:** UI afișează disclaimer-ul; matching-ul nu o tratează ca roster.

### VA-BR-016
- **Domain:** Integrity
- **Description:** Anumite răspunsuri pot ridica un indicator intern `requires_review`, invizibil candidatului.
- **Business purpose:** Semnal pentru Admin.
- **Status:** Propunere
- **Source of truth:** `14-professional-integrity.md`
- **Implementation status:** prototyped
- **Future test requirements:** candidatul nu vede flag-ul; Admin îl vede.

### VA-BR-017
- **Domain:** Journey
- **Description:** Parcursul de onboarding are 16 etape; Phase 1A prototipează interactiv doar profilul, tarifele cerute și integritatea.
- **Business purpose:** Arată programme-ul fără a implementa etapele operaționale.
- **Status:** Propunere
- **Source of truth:** Phase 1A
- **Implementation status:** prototyped
- **Future test requirements:** placeholder-ele nu scriu date operaționale.

### VA-BR-018
- **Domain:** Scoring V2
- **Description:** Nu se acordă puncte unui text doar pentru că depășește 40 de caractere.
- **Business purpose:** Evită scoring-ul formalist din `v1`.
- **Status:** Propunere
- **Source of truth:** `16-profile-scoring-v2-proposal.md`
- **Implementation status:** documented
- **Future test requirements:** două texte de lungimi diferite, fără bonus automat de lungime.

### VA-BR-019
- **Domain:** Legal
- **Description:** Categoriile din Domain E sunt propuneri. Nu sunt acorduri finale.
- **Business purpose:** Evită texte juridice nevalidate.
- **Status:** Propunere
- **Source of truth:** Phase 1A
- **Implementation status:** documented
- **Future test requirements:** UI nu prezintă placeholder-ul ca document semnat.

### VA-BR-020
- **Domain:** Standards
- **Description:** Standardele VIP, confidențialitate, commercial integrity, security și appearance sunt cerințe viitoare de Academy, contract și assessment.
- **Business purpose:** Un singur set de standarde pentru training și conduită.
- **Status:** Propunere; aspectul final așteaptă owner + legal
- **Source of truth:** `15-vip-and-client-protection.md`
- **Implementation status:** documented
- **Future test requirements:** cursurile C14–C17 acoperă standardele aprobate.

### VA-BR-026
- **Domain:** Standards
- **Description:** Apa pentru pasageri urmează ordinea FIJI Water, apoi CanO Water Still Resealable, apoi Acqua Panna. Still, aproximativ 330–500 ml, recipiente sigilate și nedeteriorate, minimum una per pasager rezervat și minimum două rezerve. Se aplică tuturor claselor de vehicul. Substituțiile neaprobate nu sunt permise, cu excepția excepțiilor autorizate.
- **Business purpose:** Prezentare consistentă de ospitalitate, independentă de clasa vehiculului.
- **Status:** Propunere de owner, 31/12/2026
- **Source of truth:** preferințe owner Phase 1A.1; `15-vip-and-client-protection.md`
- **Implementation status:** documented
- **Future test requirements:** training-ul și inspecția de calitate verifică marca, sigiliul, cantitatea și rezerva. Nicio regulă de pricing.

### VA-BR-027
- **Domain:** Operations
- **Description:** Propunere: șoferul ajunge la locația de așteptare potrivită a aeroportului cu 60 de minute înainte de ETA-ul actualizat al zborului, sub rezerva instrucțiunilor operaționale. Sosirea la aeroport, pregătirea Meet & Greet, așteptarea pasagerului, așteptarea tarifabilă și remunerarea șoferului rămân concepte separate.
- **Business purpose:** Punctualitate clară, fără a amesteca timpul de așteptare cu plata.
- **Status:** Propunere de owner, 31/12/2026
- **Source of truth:** preferințe owner Phase 1A.1; `15-vip-and-client-protection.md`
- **Implementation status:** documented
- **Future test requirements:** niciun calcul de waiting charge sau payout nu se derivă din această regulă în Phase 1A.1.

## Așteaptă owner

### VA-BR-021
- **Domain:** Accreditation
- **Description:** Dacă Academy emite acreditare operațională, durata și suspendarea.
- **Business purpose:** Status operațional clar.
- **Status:** Așteaptă owner
- **Source of truth:** `11-business-decisions.md`
- **Implementation status:** not_implemented
- **Future test requirements:** după decizie, lifecycle accreditation.

### VA-BR-022
- **Domain:** Eligibility
- **Description:** Dacă acreditarea devine input de eligibility.
- **Business purpose:** Evită legarea accidentală.
- **Status:** Așteaptă owner; implicit nu se leagă
- **Source of truth:** Phase 0B / 1A
- **Implementation status:** not_implemented
- **Future test requirements:** `driver_job_eligibility` neschimbat până la decizie.

### VA-BR-023
- **Domain:** Assessment
- **Description:** Prag, attempt-uri, randomizare.
- **Business purpose:** Examen corect.
- **Status:** Așteaptă owner
- **Source of truth:** `07-versioning-and-lifecycle.md`
- **Implementation status:** not_implemented
- **Future test requirements:** pragul vine din assessment version, nu din UI.

### VA-BR-024
- **Domain:** Commercial
- **Description:** Conținutul VL Standard Driver Rate Card și al excepțiilor aprobate.
- **Business purpose:** Remunerare contractuală independentă, dacă se aprobă.
- **Status:** Așteaptă owner
- **Source of truth:** investigația Prices + Phase 1A
- **Implementation status:** not_implemented
- **Future test requirements:** niciun tarif VL hardcoded în prototip sau UI.

### VA-BR-025
- **Domain:** Versioning
- **Description:** Dacă un profil `v1` în progress se migrează la `v2`.
- **Business purpose:** Evită schimbarea versiunii sub picioare.
- **Status:** Așteaptă owner
- **Source of truth:** `11-business-decisions.md`
- **Implementation status:** documented mapping only
- **Future test requirements:** prefill fără rescrierea submisiei v1.
