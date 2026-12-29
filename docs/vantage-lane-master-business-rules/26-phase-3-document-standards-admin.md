# 26 — Faza 3: Document Standards și Admin frontend

**Status:** implementare locală finalizată, în așteptarea review-ului.  
**Producție:** nemodificată.  
**OCR:** nu s-a rulat un rescan.  
**Import OCR:** 694 documente eligibile rămân pregătite și neautorizate.  
**Faza 4:** neîncepută.

## Obiectiv

Interfețele existente de documente folosesc resolver-ul unic din Faza 2. Administratorul vede toate câmpurile aplicabile ale documentului, fără să le caute unul câte unul într-un dropdown.

Nu s-a creat un al doilea sistem de administrare a documentelor.

## 1. Clasificarea celor 137 rezultate OCR goale

Clasificare făcută pe metadata shadow existentă din `.data/ocr-shadow/results.jsonl`. Fără rescan. Fără cerere automată de înlocuire. Documentele opționale au rămas opționale.

| Clasă | Număr | Tip problemă |
|---|---:|---|
| unsupported_document_structure | 48 | limitare OCR |
| optional_supporting_document | 40 | 39 photocards în slotul opțional counterpart + 1 opțional |
| incorrect_document_type | 32 | problemă reală de document |
| unreadable_document | 16 | problemă reală de document |
| missing_required_information | 1 | review, nu înlocuire automată |
| no_relevant_extractable_fields | 0 | — |
| processing_failure | 0 | — |
| missing_page | 0 | — |
| other_documented_reason | 0 | — |

Pe tip:

- counterpart: 40 opțional, 12 structură nesuportată, 5 tip greșit, 1 ilizibil
- hire: 4 structură nesuportată, 5 ilizibil
- MOT: 16 tip greșit, 8 structură nesuportată, 1 ilizibil
- insurance: 7 structură nesuportată, 2 ilizibil, 2 tip greșit
- V5C: 7 structură nesuportată, 3 tip greșit, 1 ilizibil
- PHV: 6 structură nesuportată, 3 tip greșit, 2 ilizibil
- PCO: 3 tip greșit, 2 ilizibil, 1 structură nesuportată
- DL: 3 structură nesuportată, 2 ilizibil, 1 informație lipsă

48 sunt probleme reale de document. 48 sunt limitări OCR. 39 sunt alternativa acceptată de photocard în slotul opțional. Niciun document nu a fost cerut spre înlocuire doar pentru că OCR a returnat câmpuri goale.

Confirmările live din producție sunt **263**, nu 262. Orice import viitor trebuie să citească starea curentă a bazei, nu snapshot-ul shadow.

## 2. Standarde versionate

Configurația comună este `lib/document-intelligence/document-standards.ts`. Versiunea Fazei 3 a fost `2026-12-28.phase3.v1`. Corecțiile finale de acceptanță au ridicat-o la `2026-12-29.phase3.v2`.

Fiecare standard definește obligativitate, aplicabilitate condiționată, câmpuri obligatorii/opționale/critice, pagini, dovezi acceptate, autoritate, expirare, verificare, template OCR, afișare frontend, acțiuni de review și ghid de upload. Imaginile specimen nu au fost generate.

Counterpart și Hire Agreement rămân opționale. Operator Licence rămâne opțional în Driver App.

## 3. Matrice scheme

| Document | Schemă Admin | Opțional | Câmpuri noi față de Faza 2 |
|---|---|---|---|
| Driving Licence | da | nu | schema existentă, review complet |
| PCO Driver Licence | da | nu | schema existentă, review complet |
| PHV Vehicle Licence | da | nu | grant date, restrictions, capacity |
| Insurance Certificate | da | nu | schedule reference |
| MOT Certificate | da | nu | test result deja în catalog; deadline din calculatorul existent |
| V5C Logbook | da | nu | variant, VIN |
| Proof of Identity | da | condiționat | tip, titular, DOB, valabilitate |
| Proof of Address | da | nu | tip, titular, adresă, postcode, dată |
| Bank Statement | da | nu | titular, identificator mascat, dată, ownership |
| Electronic Counterpart | da | da | licence, check code, valabilitate, puncte |
| Hire Agreement | da | da | firmă, hirer, VRM, date, uz |
| Operator Licence | da | da în Driver App | schema existentă, correction unificat |

Bank statement nu extrage tranzacții, solduri sau alte date financiare. Identificatorul de cont este mascat.

## 4. Review unificat

`UnifiedDocumentReview` afișează toate câmpurile aplicabile simultan: preview, valoare operațională, declared, OCR, confirmed, official, sursă, confidence, pagină, status, motiv mismatch.

Stări: MATCH, MISMATCH, MISSING, UNCONFIRMED, CONFIRMED, OFFICIALLY_VERIFIED, NOT_APPLICABLE, NEEDS_REVIEW.

OCR rămâne propunere. Declared nu este afișat ca administrator-confirmed. Save review confirmă doar câmpurile bifate.

Aceleași scheme și `applyAdminCorrection` sunt folosite în Driver Profile → Documents, Documents Centre, Fleet Driver Dossier, Document Intelligence și OCR exception review.

Acțiunile de request missing page / replacement / supporting evidence / mark for review / targeted rescan sunt locale. Nu trimit notificări.

## 5. V5C, insurance, PHV, MOT

V5C arată registration, make, model, variant, first registration, colour, fuel, VIN, keeper și keeper address. Categoria comercială vine din catalog și nu este prezentată ca text tipărit pe V5C. Anul declarat al vehiculului rămâne distinct de first registration. Data de first registration nu este inventată.

Keeper diferit nu este eșec automat. V5C nu este dovadă de ownership. Hire rămâne opțional.

Insurance păstrează template-urile existente. Hire and Reward incert rămâne NEEDS_REVIEW.

PHV nu marchează colour, capacity, grant date sau restrictions ca missing când documentul autorității nu le conține.

MOT folosește calculatorul existent `mot-due`. Nu există un al doilea calculator.

## 6. CASE-DRV-001

Comparație read-only. Contul de producție nu a fost modificat.

Documentele CASE-DRV-001 au fișier pentru DL, counterpart, identity, address, bank, PCO, PHV, MOT, insurance, V5C și hire. Operator licence este gol și opțional.

Observații din payload și din sesiunea Admin locală autentificată:

- DL și PCO: confirmări existente, vizibile ca administrator-confirmed.
- PHV: confirmări existente; colour, capacity, grant date și restrictions apar NOT APPLICABLE pentru autoritatea documentului.
- Insurance: câmpurile sunt vizibile; Hire and Reward apare ca declared, nu ca verificare oficială.
- MOT: certificate expiry, operator deadline, autoritate și exemption sunt separate; test result lipsește și nu a fost inventat.
- V5C: toate câmpurile schemei sunt vizibile; first registration, fuel, VIN, variant și manufacture year lipsesc în evidența curentă și rămân MISSING; keeper diferit este review, nu eșec automat.
- Identity, address, bank, counterpart și hire au acum schemă structurată. Pentru CASE-DRV-001 nu există field sets OCR/confirmed pe identity, address, bank și counterpart, deci câmpurile apar MISSING. Nu s-au fabricat valori.
- Hire are registration declared și restul câmpurilor lipsă.

Verificarea vizuală a deschis Profile → Documents și review-ul unificat pentru V5C, hire, insurance, MOT, PHV, PCO și bank. Preview-urile au fost blur-ate, iar valorile personale au fost mascate în sesiune. După restart-ul serverului local, Admin cere din nou autentificare. Fișierele temporare de screenshot nu au rămas pe disc. Pentru DL, identity, address și counterpart, schema este implementată și documentele există; review-ul vizual al acestor patru ecrane trebuie reluat după autentificare.

## 7. Fișiere schimbate

- `lib/document-intelligence/types.ts`
- `lib/document-intelligence/field-catalog.ts`
- `lib/document-intelligence/document-standards.ts`
- `lib/document-intelligence/empty-ocr-classification.ts`
- `lib/document-intelligence/field-review-state.ts`
- `lib/document-intelligence/v5c-review.ts`
- `lib/document-intelligence/comparison.ts`
- `lib/document-intelligence/service.ts`
- `lib/document-intelligence/document-identity.ts`
- `lib/document-intelligence/repositories/compliance.repository.ts`
- `lib/document-intelligence/parsers/index.ts`
- `lib/document-intelligence/parsers/v5c.ts`
- `lib/document-intelligence/parsers/insurance.ts`
- `lib/document-intelligence/parsers/personal.ts`
- `lib/document-intelligence/hooks/useDocumentCompliance.ts`
- `lib/document-intelligence/phase3-admin.test.ts`
- `lib/document-intelligence/document-intelligence.test.ts`
- `lib/features/documents/document-display.ts`
- `components/document-review/UnifiedDocumentReview.tsx`
- `components/document-intelligence/FieldComparisonTable.tsx`
- `components/document-intelligence/DocumentDetailsPanel.tsx`
- `components/documents/ShadowExceptionReview.tsx`
- `app/api/admin/drivers/[id]/document-compliance/fields/route.ts`
- `scripts/classify-empty-ocr.ts`
- `package.json`
- `docs/vantage-lane-master-business-rules/22-implementation-tracking.md`
- `docs/vantage-lane-master-business-rules/26-phase-3-document-standards-admin.md`

## 8. Bază de date și migrări

Faza 3 nu adaugă migrare nouă. Schemele noi stau în `document_field_sets.fields`.

Migrările pregătite anterior rămân neaplicate:

- Faza 1: `supabase/migrations/20261228120000_vehicle_age_policy_v1.sql`
- Faza 2: `supabase/migrations/20261228180000_document_field_resolver_v1.sql`

`vehicles.first_registration_date` nu a fost scris în producție.

## 9. Teste

- `lib/document-intelligence/phase3-admin.test.ts` — 14/14
- `npm run test:document-intelligence` — 105/105, inclusiv cele 14 teste Faza 3
- `npm run test:compliance` — 13/13
- `npx tsc --noEmit` — pass

## 10. Dependențe rămase

- Autentificare Admin locală pentru reluarea verificării vizuale pe DL, identity, address și counterpart.
- Importul OCR în producție rămâne neautorizat și trebuie să valideze cele 263 confirmări live.
- Migrarea urgentă de vechime 2027 rămâne operațiune separată.
- Onboarding-ul Driver App rămâne Faza 4.
- Enforcement-ul centralizat rămâne Faza 5.
- Verificarea oficială completă rămâne Faza 8.
- Imaginile specimen rămân nepublicate până la aprobare.

## 11. Rollback

1. `git revert` pe checkpoint-ul local al Fazei 3, sau revenire la `049fee9`.
2. Nu există migrare de producție de anulat pentru Faza 3.
3. `.data/ocr-shadow` rămâne local și neatins de import.

## 12. Producție

Producția a rămas neschimbată la inspecția read-only din această fază:

- `admin_confirmed`: 263
- `ocr_extracted`: 664
- `officially_verified`: 0

Fără import, fără rescan, fără migrare, fără aprobări, fără notificări, fără deploy, fără push.
