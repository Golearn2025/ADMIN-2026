# 28 — Faza 3 finală: corecții de acceptanță

**Status:** corecții locale de acceptanță. Producția nu a fost modificată.  
**Faza 4:** acceptată ulterior.  
**Faza 5:** acceptată la 30/12/2026, fără enforcement. Enforcement-ul centralizat de activare nu este activ.  
**Checkpoint-uri păstrate:** `39533e7`, `81c305d`, `049fee9`, `06b471a`.  
**OCR / import / migrare / deploy / push:** nu s-au rulat.

## 1. Fotografii obligatorii

VL-DEC-005, corectat la 30/12/2026, cere cele patru fotografii originale: Exterior Front, Exterior Rear, Interior Front, Interior Rear. Exterior Side nu este necesară.

VL-DEC-006 cere fotografia de profil aprobată înainte de activarea șoferului.

Înainte: Faza 3B trata fotografiile ca opționale / `Optional document not provided`.  
După: fotografiile sunt dovezi obligatorii. Lipsa afișează `Required photograph not provided`.

Fotografiile rămân separate de contoarele 5+4. Nu intră în 9/9.

## 2. Documents Centre — By Document

Înainte: lista By Document depindea de `identity_fields` și de colapsarea identity; dimensiunile complete apăreau doar după deschiderea review-ului sau a dosarului. Interogarea field-set pe lista completă de identificatori putea eșua și lăsa rândurile ca `Existing document without OCR`.

După: API-ul încarcă straturile declared / OCR / confirmed / official în chunk-uri, aplică același resolver și trimite `fields` plus `status_dimensions`. `SharedDocumentTable` folosește aceleași dimensiuni ca Driver Profile și Fleet Driver Dossier, fără deschiderea fiecărui document.

## 3. Versiune standarde

`DOCUMENT_STANDARDS_VERSION` este `2026-12-29.phase3.v2`.

## 4. Mediu local

`.env.development.local` și copia dezactivată de override local lipsesc. Nu au fost restaurate: Supabase local `127.0.0.1:54321` nu rulează, iar restaurarea override-ului a rupt anterior login-ul.

Admin-ul local încarcă `.env.local` și vorbește cu proiectul Supabase de producție (host `*.supabase.co`). UI-ul local nu este un sandbox izolat. Deschiderea documentelor este în principal citire; generarea preview poate scrie în storage dacă preview-ul lipsește. Configurația de producție nu a fost schimbată.

## 5. Review vizual

Capturile sanitizate sunt în `phase-3-final-visual-review/`. Cazul operațional este CASE-DRV-001. Nu s-au salvat modificări pe acest caz.

## 6. Teste

- `npm run test:phase3`
- `npm run test:document-intelligence`
- `npm run test:compliance`
- `npx tsc --noEmit`

## 7. Limitări rămase

- Căutarea By Document nu potrivește codul intern de șofer.
- Enforcement-ul de activare pe fotografii rămâne Faza 5.
- Sloturile Admin Interior Front / Interior Rear nu au fost remapate la Side.
- Aplicarea locală folosește datele de producție; nu este un mediu de scriere izolat.
- Faza 4 nu a început.
