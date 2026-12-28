# 25 — Faza 2: Single Source of Truth și integrarea OCR

**Status:** implementare locală finalizată, în așteptarea review-ului.  
**Producție:** nemodificată.  
**OCR:** nu s-a rulat un rescan.  
**Faza 3:** autorizată ulterior; vezi `26-phase-3-document-standards-admin.md`.

## Obiectiv

Informațiile existente din documente și rezultatele OCR sunt citite printr-un resolver unic. OCR rămâne o propunere. Confirmările administratorului și verificările oficiale curente au prioritate.

## Resolver

`lib/document-intelligence/field-resolver.ts`

Ordine operațională pentru dovezi curente:

1. `officially_verified` curent
2. `admin_confirmed`
3. `declared`
4. coloană legacy, doar ca fallback de compatibilitate

`ocr_extracted` este `proposal`. Nu este valoare operațională. Nu este tratat ca verificare legală.

O verificare oficială de pe o versiune anterioară a documentului este stale și nu înlocuiește dovezile curente.

## Citiri unificate

Consumatorii următori folosesc valoarea operațională sau același payload:

- Driver Profile → Documents
- Documents Centre
- Fleet Driver Dossier, prin același `DriverDocumentsTab`
- Document Intelligence / OCR Review
- summary compliance
- MOT operator due
- TfL weekly reporting
- notificările către șofer

`GET /api/admin/documents` încarcă și `ocr_extracted` / `officially_verified`. Payload-ul expune `ocr_fields` și `confirmed_fields`.

`GET` compliance nu mai scrie `declared`.

## Scrieri unificate

Corecțiile de administrator trec prin `applyAdminCorrection`:

- review structurat
- dialogurile legacy de număr / autoritate / expirare
- Operator Licence

Declared și OCR originale rămân. Corecția se scrie o dată în `admin_confirmed`, cu audit pe câmp. Coloanele legacy rămân proiecții de compatibilitate pentru Driver App.

## Import shadow

Dry-run local, fără scrieri în producție.

| Indicator | Valoare |
|---|---|
| Rezultate shadow | 831 |
| Potrivire versiune curentă producție | 831 |
| Eligibile pentru import OCR | 694 |
| Omise, extracție goală | 137 |
| Confirmări în inventarul shadow | 262 |
| Confirmări live în producție la verificare | 263 |
| OCR producție live | 664 |
| `officially_verified` live | 0 |
| Rescan | 0 |
| Import producție | neexecutat |

Importul pregătit scrie doar stratul OCR. Nu creează confirmări și nu creează verificare oficială. Duplicatele și documentele înlocuite sunt omise. Rollback-ul local restaurează store-ul izolat.

Producția a crescut de la 262 la 263 confirmări după inventarul shadow. Un import ulterior trebuie să citească confirmările live, nu doar inventarul.

## CASE-DRV-001

Identitate reverificată read-only: o singură potrivire pe ordinea alternativă de nume. Contul de producție nu a fost modificat.

Documentele structurate DL, PCO, PHV, Insurance, MOT, V5C au payload compliance cu straturi și sursă operațională. Documents Centre expune OCR. Profile Documents afișează valorile confirmate acolo unde există confirmare. Insurance și V5C rămân neconfirmate; valoarea operațională este declared, OCR rămâne propunere.

Corecțiile de număr PCO și expirare au fost demonstrate pe fixture izolat, nu pe contul real.

## Faza 3 — goluri frontend rămase

Rămân fără schemă structurată completă:

- proof of identity
- proof of address
- bank statement
- electronic counterpart
- hire agreement
- câmpurile extra de catalog încă goale în producție: insurance insurer/underwriter/broker, V5C first registration / fuel / year, PHV colour / capacity, MOT result

Acestea nu au fost implementate în Faza 2.

## Teste

- `lib/document-intelligence/phase2-ssot.test.ts` — 19/19
- `npm run test:document-intelligence` — 91/91
- `npm run test:compliance` — 13/13
- `npx tsc --noEmit` — pass

## Restricții respectate

Fără migrare producție, fără import producție, fără rescan, fără modificare șofer real, fără aprobări de documente, fără deploy, fără push, fără website / Customer App / pricing / Cristi / RLS.
