# 04 — Reguli șofer și profil

Sursa: inventar `02`, Driver App pe disc, schema live, audit `03`. Fără PII.

## Principiu viitor (propus, neimplementat)

Colectare o singură dată. OCR doar pentru precompletare. Șoferul confirmă. Introducerea manuală rămâne dacă OCR eșuează. Admin corectează. Nu se rescriu confirmările existente. VL-BR-050.

## Inventar câmpuri

| Câmp | Tabel.coloană | Ecran Driver App | Ecran Admin | Obligatoriu azi | Validare | Editabil | OCR poate popula | Duplicat | Activare azi | Reporting | Legal |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Prenume | `drivers.first_name` | Signup, settings | Driver details | da | non-empty | da | nu la signup | settings, profil | da | TfL forenames parțial | identitate |
| Middle names | **absent** | absent | nu ca profil | — | — | — | da, forenames | OCR vs profil | nu | TfL forenames | DECISION VL-DEC-002 |
| Nume | `drivers.last_name` | Signup, settings | da | da | non-empty | da | nu | settings | da | surname | identitate |
| DOB | `driver_profile_extended.date_of_birth` | Settings, nu onboarding | registru | nu la onboarding | dată | da | da, nepreluat | OCR vs profil | nu | da, 8/139 | DECISION VL-DEC-003; reporting cere dată |
| Email | `drivers.email` / auth | Signup, settings | da | da | email | da | nu | settings | da | contact | cont |
| Telefon | `drivers.phone` | Signup, settings | da | da | phone | da | nu | settings | da | contact | cont |
| Adresă | `driver_profile_extended.home_address` | Settings | registru | nu la onboarding | text | da | da | proof_of_address | nu | da, 15/139 | DECISION VL-DEC-001 |
| Postcod | în `home_address` / document | Settings | registru | nu ca onboarding | text | da | da | document | nu | da | DECISION |
| Poză profil | `drivers.profile_photo_url`, `profile_photo_status` | Onboarding obligatoriu; tab profil | review poză | da în app | crop 1:1 | da | nu | drivers vs documents | nu ca approved | prezentare | DECISION VL-DEC-006 |
| Bank holder / account / sort | `driver_bank_details` | Settings | da | nu la onboarding | text | da | parțial | bank_statement | nu | plăți | DECISION VL-DEC-004 |
| Număr permis | `driver_documents.licence_number` | Upload, fără input live | review | document da | upload | prin document | da | nu structurat pe profil | document da | da; 78 cu număr | licență |
| Număr PCO | document `pco_licence` | Upload | review | document da | upload | prin document | da | input live absent | document da | da | licență |
| Autoritate șofer | `driver_documents.issuing_authority` | nu ca ecran dedicat | review | nu ca listă | OCR/admin | admin | da, calitate slabă | PHV separat | nu curată | da | VL-BR-047 |
| Operator licence | `drivers.operator_licence_*` | necolectat | da | nu | — | admin | nu din app | descriere greșită PCO | nu | 1/139 | VL-DEC-010 |
| Chestionar onboarding | — | neidentificat în cei 5 pași | — | — | — | — | — | — | nu | — | UNVERIFIED VL-BR-049 |

## Onboarding actual Driver App

1. Profile — doar poză (`ProfileOnboardingScreen.tsx`).
2. Driver Docs — permis, counterpart, PCO, bank, identity, address.
3. Vehicle — catalog, culoare, an, număr.
4. Car Docs — 4 acte + 4 poze originale (Exterior Front, Exterior Rear, Interior Front, Interior Rear); Exterior Side nu este necesară; hire opțional.
5. Review — submit `pending_approval`.

Signup colectează nume, email, telefon prin `create_driver_onboarding(p_first_name, p_last_name, p_phone)`.

## Probleme cunoscute, reverificate

- DOB în settings, nu onboarding. 8/139.
- Middle name lipsește. Coloană inexistentă.
- Profil extins 15/139. Bank details 15/139.
- Introducere duplicată. VL-BR-050.
- Numere de licență nu sunt consecvent structurate pe profil. VL-BR-045, VL-BR-046.
- `pco_licence` descris ca operator licence în `documents-api.ts`.

## Ce trebuie completat înainte de activare

Azi, activarea Admin cere doar `driver_compliance_v3.compliance_status = ok`: 5 documente șofer + 4 acte auto pe fiecare vehicul, fără expirări pe rânduri required. Nu cere DOB, adresă, bancă structurată, poză aprobată, autoritate curată, operator licence.

Câmpurile de profil obligatorii înainte de activare **nu sunt confirmate**. Vezi VL-DEC-001, VL-DEC-002, VL-DEC-003, VL-DEC-004, VL-DEC-006.

Cerințele legale de licențiere (permis valid, licență PHV driver validă, identitate) nu sunt opționale ca business; sunt obligații de conformitate. Forma exactă de colectare profil rămâne de confirmat unde nu e deja document obligatoriu.

## Recomandare, fără implementare

- Păstrează documentele obligatorii deja required.
- Colectează o dată, la onboarding, câmpurile pe care owner-ul le confirmă.
- OCR precompletează; șoferul confirmă.
- Nu activa automat doar pentru că OCR a potrivit.
- Remediază șoferii existenți după decizie, fără a șterge aprobarea istorică.
