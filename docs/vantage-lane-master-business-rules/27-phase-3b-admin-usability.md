# 27 — Faza 3B: utilizabilitate Admin și corecții de status document

**Status:** implementare locală finalizată.  
**Producție:** nemodificată.  
**Faza 4:** neîncepută.  
**Checkpoint anterior:** `81c305d`. Checkpoint-urile `049fee9` și `06b471a` rămân în istoric.  
**OCR / import / migrare / deploy / push:** nu s-au rulat.

## Obiectiv

Corecții țintite pe statusurile de document, câmpurile opționale, dovezile alternative și review-ul unificat. Nu s-a creat un al doilea sistem de documente. Resolver-ul din Faza 2 și `applyAdminCorrection` rămân neschimbate ca flux de scriere.

## 1. Dimensiuni independente de status

Fiecare document afișează separat:

- aprobare: Not provided, Pending review, Approved, Rejected, Replacement requested
- extracție: Not extracted, Extracted, Partially extracted, Extraction failed, Unsupported structure, Document type mismatch, Not applicable
- verificare evidență: Unconfirmed, Administrator confirmed, Partially confirmed, Officially verified, Official verification required, Conflicting evidence
- compliance operațional: evaluarea existentă de aprobare/expirare/MOT. Nu există un al doilea motor de compliance.

OCR incomplet nu produce neconformitate operațională. Aprobarea administratorului nu produce singură compliance operațional.

## 2. Statusuri de listă

Eticheta generică `Incomplete` nu mai este folosită pentru condiții fără legătură. Lista distinge document lipsă, document existent fără OCR, extracție parțială, informație opțională lipsă, informație neconfirmată, informație confirmată, tip greșit, document expirat și document opțional nefurnizat.

Aceleași etichete sunt folosite în Driver Profile, Documents Centre și Fleet Driver Dossier prin `SharedDocumentTable` și `document-display.ts`.

## 3. Câmpuri obligatorii și opționale

Standardele Fazei 3B au rămas `2026-12-28.phase3.v1`, cu note de review pentru Proof of Address. Corecțiile finale de acceptanță au ridicat versiunea la `2026-12-29.phase3.v2`.

- kilometrajul MOT lipsa nu invalidează MOT
- colour, capacity, grant date și restrictions PHV rămân NOT APPLICABLE când autoritatea nu le tipărește
- informația de asigurare necesară acoperirii rămâne review
- keeper-ul V5C rămâne separat de identitatea vehiculului
- lipsa OCR nu este tratată ca dovadă că documentul original nu conține informația

## 4. Identitate, adresă, documente opționale

Un permis UK photocard poate satisface proof of identity chiar dacă slotul de identitate are deja fișier. Identitatea nu este aprobată automat. Fișierele existente nu sunt șterse.

Un photocard în Proof of Address nu este acceptat sau respins doar pentru că este photocard. Dacă evidența de nume, adresă și postcod lipsește, se afișează un motiv specific de review. Înlocuirea nu este cerută automat. Master Business Rules nu definesc o fereastră de recență separată pentru adresă.

Counterpart și Hire rămân opționale. Reversul photocard din Counterpart este evidență de suport, nu verificare DVLA. V5C în Hire este evidență de vehicul, nu contract de închiriere verificat.

## 5. Comparație V5C

Review-ul arată declared, V5C, catalogue, PHV, MOT și insurance. Modelul declarat, modelul extras și modelul din catalog sunt afișate separat. Anul de fabricație rămâne distinct de first registration. Un câmp OCR indisponibil nu este o discrepanță confirmată. Modelul înregistrat nu este suprascris silențios.

## 6. Review

`UnifiedDocumentReview` afișează dimensiunile de status, sursa câmpului, confirmarea administratorului și discrepanțele fără expandare obligatorie. Preview-ul este mai mare, are indicator de încărcare și se remontează la schimbarea documentului, ca preview-ul anterior să nu rămână lângă câmpurile următoare.

## 7. Fișiere

- `lib/document-intelligence/document-status-dimensions.ts`
- `lib/document-intelligence/supporting-evidence.ts`
- `lib/document-intelligence/phase3b-admin.test.ts`
- `lib/document-intelligence/service.ts`
- `lib/document-intelligence/types.ts`
- `lib/document-intelligence/v5c-review.ts`
- `lib/document-intelligence/document-standards.ts`
- `lib/document-intelligence/preview-url.ts`
- `lib/features/documents/document-display.ts`
- `components/documents/SharedDocumentTable.tsx`
- `components/document-review/UnifiedDocumentReview.tsx`
- `components/document-intelligence/DocumentPreview.tsx`
- `app/(admin)/drivers/components/tabs/DriverDocumentsTab.tsx`
- `package.json`

## 8. Teste

- `lib/document-intelligence/phase3b-admin.test.ts` — 16/16
- `npm run test:document-intelligence` — 121/121
- `npm run test:compliance` — 13/13
- `npx tsc --noEmit` — pass

## 9. Verificare vizuală

Capturile CASE-DRV-001 din sesiunea 3B au fost blocate de ecranul Mac. Recaptura finală sanitizată este în `phase-3-final-visual-review/`. Producția nu a fost modificată.

## 10. Producție

Recheck read-only:

- `admin_confirmed`: 263
- `ocr_extracted`: 664
- `officially_verified`: 0
- documente shadow: 831

Fără import, fără rescan, fără migrare, fără aprobări, fără notificări, fără deploy, fără push.
