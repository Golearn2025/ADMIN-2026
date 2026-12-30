# Faza 4 — rezumat acoperire flotă

**Sursă:** producție read-only, 29/12/2026  
**Matrice sanitizată:** `docs/vantage-lane-phase-4/fleet-coverage-matrix.json`  
**PII:** exclus

## Populație

- 140 șoferi live, toți pe organizația Vantage Lane în clasificarea folosită
- 120 vehicule, 114 nesterse, 6 șterse
- 670 documente șofer, 743 documente vehicul
- Niciun șofer suspendat observat
- Status: 100 approved, 28 draft, 7 pending_approval, 5 inactive
- Lifecycle: 100 approved_active, 40 pending_or_unapproved

## Dovezi șofer

Cerințe DB live: driving licence, PCO, identity, address, bank. Counterpart este opțional în DB.

| Indicator | Valoare |
|---|---:|
| Fără documente | 27 |
| Lipsește cel puțin o dovadă obligatorie | 29 |
| Expirate obligatorii | 5 |
| Pending obligatorii | 13 |
| Rejected obligatorii | 0 |
| approved_active cu obligatorii lipsă | 0 |
| approved_active cu obligatorii expirate | 3 |

Identity, address, bank și counterpart: 0 field sets OCR și 0 confirmări. Official verified: 0 pe toate tipurile.

## Dovezi vehicul

Cerințe DB live: PHV, insurance, MOT, V5C. Hire opțional. Pozele sunt opționale în DB, dar Faza 4 cere Front/Rear/Side/Interior în Driver App.

| Indicator | Valoare |
|---|---:|
| Vehicule live | 114 |
| Lipsește cel puțin un document obligatoriu | 3 |
| Expirate obligatorii | 14 |
| Pending obligatorii | 10 |
| Lipsește cel puțin o poză live | 58 |
| Lipsește orice poză live | 48 |
| Slot side prezent | 0 |
| interior_front / interior_rear | 56 / 61 |
| An sub 2023 | 0 |

Un șofer are 7 vehicule. 32 șoferi nu au vehicul.

## Profil

- DOB lipsă: 132
- Adresă lipsă: 125
- Bank details lipsă: 125
- Poză profil lipsă: 11
- Poză profil neaprobată: 61
- Operator licence lipsă: 139

Activarea completă rămâne Faza 5. Lipsa detaliilor de plată nu introduce, în această fază, restricție de job.

## Contrast

- `D-f29494cc75`: pending_approval, PCO TfL, fără DOB/adresă profil, documente personale pending. Inclus în matrice; analiza nu s-a limitat la acest rând.
- CASE-DRV-001: nu a fost redus la un singur identificator în raportul sanitizat.

## Matrice

Fiecare rând de șofer și vehicul din JSON conține dovezi cerute/existente/lipsă, status, expirare, OCR și verificare, cu `rowId` anonimizat.
