# 06 — Standarde de documente

Separă: obligatoriu admin / operațional / reglementar. Nu trata cerințele legale ca decizii opționale.

## Inventar tipuri

| Tip | Entitate | DB VL | App onboarding | Activare Admin | Compliance continuă | Official | Reporting |
|---|---|---|---|---|---|---|---|
| driving_licence | driver | required | obligatoriu | da | da, expirare | DVLA posibil | da |
| pco_licence | driver | required | obligatoriu | da | da | autoritate | da |
| proof_of_identity | driver | required | permisul poate substitui în app | da | da | document | da |
| proof_of_address | driver | required | obligatoriu | da | da | nu tipic | da |
| bank_statement | driver | required | obligatoriu | da | de regulă fără expirare | nu | operațional |
| electronic_counterpart | driver | optional | obligatoriu în app | nu | nu în contor | DVLA check | supporting |
| profile_photo | driver | în afara required | obligatoriu app | nu ca approved | operațional | nu | prezentare |
| phv_licence | vehicle | required | obligatoriu | da | da | autoritate | da |
| insurance_certificate | vehicle | required | obligatoriu | da | da; H&R explicit | asigurător | da |
| mot_certificate | vehicle | required | obligatoriu | da | da; termen operațional separat | DVSA | da |
| v5c_logbook | vehicle | required | obligatoriu, un fișier | da | da | nu e ownership | da |
| hire_agreement | vehicle | optional | optional | nu | autorizare posibilă | nu | supporting |
| 4 poze auto | vehicle | optional | obligatorii app | nu | prezentare | nu | prezentare |
| operator licence | driver | coloane | necolectat | nu | nu | autoritate | da |
| DVLA check code | driver | neoperațional | nu | nu | nu | da dacă decis | nu |
| permission letter / schedules | mixed | supporting OCR | labels extra | nu | nu | nu | supporting |

Organizațiile partenere au în principal poze auto opționale, nu pachetul VL.

## Contradicții față de `required_documents`

- Counterpart și poze: optional DB, required App. VL-BR-075, VL-BR-081.
- Identity: DB tip separat; App permite acoperire prin permis. VL-BR-072.
- MOT required chiar dacă scutirea ar aplica. VL-BR-078, VL-BR-107.
- V5C required fără pagini 2+3. VL-BR-009.

## Standard comun propus: Document Standards & Upload Guides

Configurație versionată, consumabilă de Admin, Driver App și OCR:

- name, entity, authority
- required status: mandatory / optional / conditional / supporting
- pages/sections/fields
- formats, size, quality
- visual examples (specimen, negenerate aici)
- instructions
- OCR template
- validation, expiry, official verification
- rejection reasons
- effective date, version

Unele reguli pot schimba fără release nou de Driver App dacă App citește configurația: texte, obligativitate, zile reminder, liste autorități, motive respingere. Formatele noi, multi-page și conversia HEIC cer de regulă release App.

Reutilizează `required_documents`, field catalog OCR, șabloane existente. Nu dubla.

## Ghiduri vizuale obligatorii (cerință confirmată)

Pentru fiecare document: exemplu clar, pagini cerute, ce nu e acceptat. PCO: licența reală, nu doar badge-ul. Layout pe autoritate: TfL, Hertsmere, Castle Point, altele prezente în OCR (Surrey Heath, Reigate and Banstead). V5C: paginile 2 și 3. Permis: față/spate după caz. Fără imagini generate în această fază.

## V5C

Pagini 2 și 3 obligatorii. Acceptă PDF, două poze sau o poză cu ambele. Extragere: registration, make, model, colour, fuel, first registration, manufacture unde există, keeper, VIN/VRM. Compară cu declarat, catalog, PHV, MOT, asigurare, poze. Keeper diferit nu e eșec automat. V5C nu e ownership. Câmpurile valide nu se blochează pentru că altă secțiune lipsește; pagina lipsă rămâne excepție.

## Permis vs profil

Diferențe legitime de format/nume se revizuiesc, nu se resping automat. OCR nu e verificare DVLA.

## Identity / address / bank

Minimizare date. Bank statement și datele de cont sunt dublură azi. VL-DEC-004.

## PCO / PHV

Autorități în date: TfL, Hertsmere, Castle Point, Other, plus OCR unclear. Surrey Heath și Reigate apar în template-uri OCR. Extrage număr, nume, autoritate, issue, expiry. Autoritate independentă șofer și vehicul. Unknown/incorrect/inconsistent = review. Nu aplica TfL altor consilii. Badge fără expiry tipărit ≠ licență fără expirare.

## Asigurare

Template-uri: Nelson, Haven, Wakam/INSHUR, generic, schedule. Distinge insurer / broker / policyholder / named driver / fleet / rental / schedule. Hire and Reward trebuie explicit. Nu auto-aproba acoperire incertă. Text unrelated nu e provider.

## MOT

Separă: test date, certificate expiry, PHV grant date, operator MOT deadline, effective compliance deadline, first registration, exemption, authority. Vezi `09`.

## Poze auto

VL-DEC-005, corectat la 30/12/2026, cere cele patru fotografii originale: Exterior Front, Exterior Rear, Interior Front, Interior Rear. Exterior Side nu este necesară. Contorul este 4/4. Fotografia de profil rămâne separată. App onboarding le cere. DB le marchează opționale. Review manual. OCR nu se presupune că identifică modelul sau starea.

## Formate

PDF/JPG/JPEG/PNG acceptate pe fluxurile inspectate. HEIC/HEIF: onboarding redenumește în jpg fără conversie. Pipeline telefon → storage → preview → OCR UNVERIFIED end-to-end. VL-BR-083.
