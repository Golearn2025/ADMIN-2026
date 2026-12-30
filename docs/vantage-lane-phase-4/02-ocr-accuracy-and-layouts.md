# Faza 4 — autorități, layout-uri și acuratețe OCR

**Referință:** documente originale de producție, citite read-only  
**OCR anterior:** nu a fost folosit ca ground truth  
**Batch 831:** nerepetat  
**Țintă 99%:** nesustinută

## Inventar autorități

PCO: TfL, Hertsmere, Castle Point, Reigate and Banstead, Surrey Heath, nerezolvat.  
PHV: aceleași autorități, cu volume diferite.  
Nu se aplică formatul TfL consiliilor, nici invers.

## Inventar layout-uri

Vezi `00-phase-4-investigation-and-status.md` §3. Shadow `byTemplate` a fost reconciliat cu inspecția originalelor pentru layout-urile rare: Castle Point, Surrey Heath, Reigate and Banstead, badge TfL, schedule Haven/Intact, Zego, operator licence, permission letter.

## Eșantion

- 210 originale pregătite pentru inspecție, în afara Git
- 33 documente structurate scorate câmp-cu-câmp pe originale în această rulare
- 24 documente identity/address/bank inspectate ca tip de dovadă
- Layout-uri rare: câte un exemplar unde flota are n=1

Dimensiunea eșantionului este insuficientă pentru o rată de 99%. Intervalul de încredere nu este raportat ca procent unic.

## Rezultate pe câmpuri critice, eșantion inspectat

Corecte pe originalele inspectate: multe expiry-uri Hertsmere / Castle Point / Surrey Heath / Reigate; MOT expiry și test number pe certificatul de control; Nelson/Haven expiry pe certificatele inspectate; photocard DOB/expiry pe un exemplar.

Greșite, lipsă, false sau wrong-document pe originalele inspectate:

- expiry PCO/PHV TfL confundat cu issue sau start
- adresă PCO extrasă din text boilerplate sau din antetul consiliului
- fuel V5C fals
- MOT test number greșit pe un certificat, corect pe altul
- mileage MOT lipsă deși tipărit
- categorii photocard lipsă deși tipărite
- badge fără expiry extras
- insurance schedule incomplet
- Zego fără perioadă extrasă
- document greșit în slot
- imagini unreadable lăsate goale, corect

## 12 categorii

Standardele `2026-12-29.phase3.v2` au fost confruntate cu originalele. Nu s-au inventat câmpuri absente.

- Counterpart: sumar DVLA; nu este verificare oficială
- Photocard folosit ca identity: imagine suport; nu este verificare oficială DVLA
- Bank: originalele inspectate includ adesea tranzacții și solduri; cerința de business rămâne ownership/payment
- Address: s-au văzut statement-uri, V5C și photocard; nu s-a inventat o politică de vechime
- MOT: datele se iau din certificat; nu s-au inventat date MOT
- V5C: unele upload-uri au o singură pagină; keeper și vehicle details sunt secțiuni distincte

## Îmbunătățiri locale

Parserul existent a primit gărzi țintite. Dataset-ul de regresie este sintetic, fără documente reale. Producția nu a fost rescanată după aceste gărzi, deci acuratețea live rămâne cea măsurată pe extracțiile existente.

## Layout-uri nesuportate

unknown, generic PCO/insurance, schedule, permission letter, badge-only, V5C incomplet, documente greșite, fișiere unreadable, identity/address/bank fără OCR producție.
