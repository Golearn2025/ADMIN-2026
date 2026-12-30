# 16 — Decizii de business aprobate

**Status:** APPROVED  
**Data aprobării:** 28/12/2026  
**Sursă:** deciziile finale ale owner-ului. Aceste texte înlocuiesc recomandările anterioare din acest fișier.

Unde o recomandare anterioară diferă de decizia aprobată, prevalează decizia aprobată.

Deciziile deja confirmate din `01-confirmed-business-rules.md` rămân valabile.

---

### VL-DEC-001 — Complete Driver Profile
**APPROVED**

Un profil complet este obligatoriu înainte de prima activare a șoferului.

Informații personale cerute:
- First name
- Middle names, unde există
- Surname
- Date of birth
- Email
- Telephone number
- Residential address
- Postcode
- Approved profile photograph
- Applicable driving and licensing information

Se reutilizează câmpurile de profil existente. Nu se creează câmpuri personale duplicate.

Informațiile de plată sunt guvernate separat de VL-DEC-004.

### VL-DEC-002 — Middle Names
**APPROVED**

Middle names se înregistrează când există pe documentele de identitate sau pe permis.

Șoferii fără middle names nu completează valori fictive.

Se păstrează forenames legale complete pentru raportare.

### VL-DEC-003 — Date of Birth
**APPROVED**

Date of birth este obligatoriu la onboarding.

OCR trebuie să precompleteze din documentele potrivite când valoarea este disponibilă.

Șoferul confirmă sau corectează valoarea extrasă.

Nu se cere reintroducere manuală duplicată.

### VL-DEC-004 — Banking Information
**APPROVED**

Dovada contului bancar este cerută la onboarding.

Datele structurate de plată trebuie să fie complete și validate înainte de plată.

Lipsa datelor de plată blochează plata unde este necesar. Nu blochează automat eligibilitatea operațională pentru curse.

Se păstrează cerința existentă de bank statement, cu excepția cazului în care un document echivalent aprobat dovedește titularul contului.

Nu se extrag și nu se stochează tranzacții, solduri sau alte informații bancare nenecesare.

### VL-DEC-005 — Vehicle Photographs
**APPROVED**
**Corecție finală:** 30/12/2026. Această formulare înlocuiește orice instrucțiune anterioară privind Exterior Side.

Cele patru fotografii originale ale vehiculului sunt obligatorii:
- Exterior Front Photo
- Exterior Rear Photo
- Interior Front Photo
- Interior Rear Photo

Exterior Side Photo nu este necesară.

Toate cele patru trebuie aprobate înainte de prima activare a vehiculului.

Fotografiile au un indicator de aprobare separat. Contorul fotografiilor vehiculului este 4/4. Fotografia de profil rămâne obligatorie separat.

Fotografiile și aprobările existente se păstrează. Șoferii care au deja cele patru fotografii originale nu primesc solicitări pentru fotografii suplimentare.

Nu se includ în contorul legal/documentar de compliance.

Un vehicul nu devine operațional doar pentru că cele patru documente obligatorii sunt aprobate.

### VL-DEC-006 — Driver Profile Photograph
**APPROVED**

Fotografia de profil trebuie aprobată înainte de prima activare a șoferului.

Aprobarea fotografiei de profil rămâne separată de compliance-ul documentelor.

### VL-DEC-007 — Electronic Counterpart
**APPROVED**

Electronic counterpart este **OPTIONAL**.

Se elimină cerințele contradictorii de onboarding obligatoriu.

Activarea nu se blochează doar pentru că electronic counterpart nu a fost încărcat.

Documentele counterpart deja încărcate se păstrează.

Counterpart poate fi folosit ca supporting evidence. Nu constituie verificare oficială.

### VL-DEC-008 — DVLA Check Code
**APPROVED**

Se implementează un flux inițial și periodic de verificare DVLA a permisului.

Verificarea se face manual, prin canale oficiale autorizate.

Check code-ul se colectează când o verificare este cerută.

Un check code expirat sau deja folosit nu este tratat permanent ca verificare curentă.

Se înregistrează rezultatul, data, evidence și cerința de review următor.

Un counterpart încărcat nu este o verificare DVLA finalizată.

Intervalul exact de verificare periodică urmează cerințele de reglementare aplicabile și politica operațională aprobată.

Nu se inventează un interval de reglementare arbitrar.

### VL-DEC-009 — Hire Agreement
**APPROVED**

Hire Agreement rămâne **OPTIONAL**.

Nu se cere automat Hire Agreement doar pentru că registered keeper-ul V5C diferă de șofer.

Nu se respinge automat un vehicul pentru că șoferul nu este registered keeper.

Utilizarea legală a vehiculului, acoperirea de asigurare potrivită și orice autorizare cerută legal trebuie totuși stabilite.

Unde autorizarea este neclară, se creează o cerință țintită de review.

Se acceptă evidence alternativă potrivită, unde este legal validă.

Hire Agreement opțional nu devine document universal obligatoriu.

### VL-DEC-010 — Operator Licence
**APPROVED**

Informația de Operator Licence rămâne **OPTIONAL** în Driver App.

Șoferii care dețin propria operator licence o pot furniza.

Admin trebuie să poată înregistra, revizui și verifica informația.

Unde o operațiune specifică cere legal o operator licence, cerința se aplică acelei operațiuni.

Nu se cere fiecărui chauffeur o operator licence independentă.

### VL-DEC-011 — MOT
**APPROVED**

Se aplică cerințele MOT oficiale verificate pentru fiecare autoritate de licențiere suportată.

Regulile TfL nu se aplică automat la Hertsmere, Castle Point sau alte autorități.

Se disting certificate expiry, operator-specific deadline și exemption.

Nu se fabrică date sau certificate MOT.

### VL-DEC-012 — Official Verification
**APPROVED**

Verificarea oficială se face **MANUAL**.

Nu se implementează integrări automate DVLA, DVSA, TfL sau council în această fază.

Admin are un workflow pentru:
- Verification required
- Verification pending
- Verified
- Verification failed
- Verification expired
- Verification unavailable

Se înregistrează:
- Verification source
- Verification date
- Administrator
- Result
- Relevant evidence
- Next verification date, unde este aplicabil

Doar o verificare oficială reală finalizată poate crea evidence `officially_verified`.

OCR și review-ul de document al administratorului nu sunt echivalente cu verificarea oficială.

### VL-DEC-013 — Driver Activation
**APPROVED**

Prima activare a șoferului cere:
- Complete personal profile
- Approved profile photograph
- All applicable mandatory driver documents compliant
- At least one approved and operationally compliant vehicle
- Approved mandatory photographs for that vehicle
- Completed and accepted Vantage Lane chauffeur assessment
- Any applicable legally required verification

Activarea nu se reduce la un simplu contor istoric de documente aprobate.

Se folosește sistemul existent de chauffeur assessment, unde este disponibil.

Nu se inventează un prag nou de scoring.

Se păstrează întrebările și regulile de evaluare deja aprobate.

### VL-DEC-014 — Offline Advance Bookings
**APPROVED**

Șoferii eligibili pot vedea și accepta curse avans cât timp sunt offline.

Statusul online nu devine cerință generală pentru eligibilitatea curselor avans.

Se păstrează regulile existente ASAP și immediate-dispatch.

Se separă:
- Account status
- Operational compliance
- Vehicle eligibility
- Online status
- Availability
- Existing booking commitments

### VL-DEC-015 — Vehicle Year
**APPROVED**

Se păstrează anul declarat al vehiculului și se verifică prin evidence potrivită.

Data V5C de first registration se stochează separat.

Anul de fabricație și data de first registration nu se tratează tacit ca identice.

Unde evidence nu stabilește anul declarat, se creează o cerință de review. Nu se inventează o valoare.

### VL-DEC-016 — Model Compatibility
**APPROVED**

Nu se introduc substituții suplimentare de model.

Se păstrează doar regulile de compatibilitate deja aprobate.

Cursele BMW 7 Series pot primi BMW 7 Series sau BMW i7 compatibil.

Mercedes EQS nu substituie Mercedes S-Class.

Cursele pe categorie generală pot primi vehicule eligibile din acea categorie.

Identitatea reală a vehiculului se păstrează.

### VL-DEC-017 — Proof of Identity
**APPROVED**

Un permis UK photocard poate satisface proof of identity când îndeplinește cerințele de identificare aplicabile.

Nu se cer upload-uri duplicate ale aceluiași document valid, fără necesitate.

Dacă permisul nu satisface identity, se cere un document de identitate acceptat separat.

Cerința de identity se reprezintă explicit în compliance, chiar când același document dovedește mai multe cerințe.

Nu se creează fișiere fizice duplicate doar pentru contor.

### VL-DEC-018 — Existing Driver Remediation
**APPROVED**

Șoferii existenți aprobați primesc o fereastră de remediere de 30 de zile pentru cerințele interne nou introduse.

Fereastra începe când noile cerințe sunt activate și comunicate.

Exemple:
- Missing profile information
- Missing middle names
- Missing date of birth
- Missing required photographs
- Newly introduced internal assessment requirements

Șoferii existenți nu se dezactivează automat doar pentru că au apărut câmpuri interne noi.

După termenul de remediere, se aplică cerințele interne.

Grația nu se aplică pentru:
- Expired driving licences
- Expired PCO licences
- Expired PHV licences
- Invalid insurance
- Overdue mandatory MOT requirements
- Unlawful licensing combinations
- Other existing legal compliance failures

Rezervările existente nu se anulează automat.

### VL-DEC-019 — Incompatible Licensing Authorities
**APPROVED**

Unde autoritățile de licențiere ale șoferului și vehiculului par incompatibile:
- se creează o cerință de review
- dispatch-ul este oprit până sunt stabilite cerințele legale aplicabile
- se afișează motivul exact
- un administrator autorizat poate revizui

Administratorul nu poate trece peste o incompatibilitate legală confirmată.

Numele autorităților se normalizează înainte de comparare.

Descrierile textuale echivalente nu se tratează ca autorități diferite.

### VL-DEC-020 — Non-TfL Operations
**APPROVED**

Operațiunile non-TfL urmează aranjamente de subcontractare legale, documentate.

Nu se dispecerizează direct șoferi sau vehicule non-TfL sub licența de operator TfL Vantage Lane unde acest lucru nu este permis legal.

Se înregistrează:
- Responsible operator
- Operator licensing authority
- Operator licence number
- Relevant driver and vehicle
- Subcontracting or referral details
- Booking responsibility
- Applicable reporting obligations

Nu se presupune că orice cursă non-TfL trebuie exclusă din orice înregistrare TfL.

Se determină cerințele aplicabile de raportare pentru booking și subcontractare.

Se păstrează un audit trail complet.

---

## Recomandări anterioare înlocuite

| ID | Recomandare anterioară | Decizie aprobată |
|---|---|---|
| VL-DEC-001 | Adresă + postcod la activare | Profil complet, inclusiv DOB, middle names unde există, poză aprobată |
| VL-DEC-002 | Forenames opțional | Middle names înregistrate când există; fără valori fictive |
| VL-DEC-004 | Statement la onboarding; cont înainte de plată | Statement/echivalent la onboarding; datele de plată blochează plata, nu job eligibility |
| VL-DEC-005 | Poze obligatorii la onboarding, fără activare | 4 poze aprobate înainte de prima activare a vehiculului; indicator separat |
| VL-DEC-007 | Counterpart supporting pentru DVLA | Counterpart OPTIONAL; nu blochează activarea |
| VL-DEC-008 | Check code doar periodic, neblocker | Flux inițial și periodic manual; intervalul nu se inventează |
| VL-DEC-009 | Hire obligatoriu dacă keeper ≠ șofer | Hire OPTIONAL; keeper diferit nu e respingere automată; review dacă autorizarea e neclară |
| VL-DEC-012 | DVLA check code + DVSA + manual | Verificare oficială MANUALĂ; fără integrări automate în această fază |
| VL-DEC-013 | 5+4 + poză + profil | Activare completă, inclusiv vehicul conform, 4 poze, assessment |
| VL-DEC-018 | Fereastră comunicată, fără durată | 30 de zile pentru cerințe interne noi; fără grație pentru documente legale expirate |

---

## Nu sunt decizii deschise

Restricție T-7; reminder 30/15/7/1; restaurare; șofer vs vehicul; V5C 2+3; ghiduri; PCO licență nu badge; 4 ani din 2027; 2023–2026 până atunci; 7 Series/i7; EQS Executive; EQS ≠ S-Class; Luxury general; EV independent; fără categorii EV client; contor currently compliant; păstrare OCR; reutilizare automatizări; securitate amânată ca fază; catalog și culori confirmate; allowed colors gol; fără extra culori; keeper ≠ eșec automat; V5C ≠ ownership; OCR ≠ official; fără anulare automată.
