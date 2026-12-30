# 07 — Standarde de upload în Driver App

Sursa: cod pe disc, branch `v5.0-incoming-offer-alerts-docs-gate` @ `51b4115` plus fișiere murdare. Build-ul instalat este UNVERIFIED. Capturi de ecran pe device nu s-au făcut.

## Ecrane

| Capabilitate | Onboarding | Tab Documents |
|---|---|---|
| Instrucțiuni text | da | `UploadGuidelines.tsx`, fără imagini |
| Imagini exemplu | nu | nu |
| Cameră / galerie | da | da |
| PDF | da, un fișier | da, un fișier |
| HEIC | redenumit jpg, fără conversie pixeli | comportament local murdar; conversie nedovedită |
| Multi-pagină / multi-foto | nu | nu |
| Preview înainte de upload | nu | nu, doar nume/mărime |
| Preview după upload | doar poze auto | doar poze |
| Retake / replace | da | da |
| Progres procentual | nu | flag intern |
| Feedback calitate înainte de submit | nu | nu |
| Bucket acte auto | `vehicle-documents` | poate `driver-documents` |

Limite observate în audit: onboarding 12MB; guidelines Documents menționează 10MB. De realiniat la o singură valoare în configurație.

## Lipsuri față de standardele confirmate

- Fără ghid vizual. VL-BR-011.
- PCO descris ca operator licence; fără specimen licență. VL-BR-012.
- V5C un fișier. VL-BR-009, VL-BR-010.
- Counterpart opțional. Cele 4 poze originale (Front, Rear, Interior Front, Interior Rear) sunt obligatorii în App și opționale în DB. Exterior Side nu este necesară. VL-BR-C01, VL-DEC-005.
- Permisul acoperă identity în App. VL-BR-072.
- Fără preview document, fără quality gate.
- HEIC redenumit. VL-BR-083.

## Ce poate veni din configurație fără release

Texte, liste de documente required dacă App le citește din DB, motive de respingere, zile reminder, liste autorități.

## Ce cere de regulă release App

Multi-page/multi-photo, conversie HEIC reală, preview, ghiduri vizuale în UI, ecrane noi de profil, schimbarea bucket-ului, semnătura de acceptare.

## Recomandare

Un singur standard de upload, aceleași documente ca Admin/DB/OCR, ghiduri specimen, V5C în cele trei forme confirmate, HEIC convertit sau respins explicit. Nu genera imagini în această fază. Nu implementa.
