# Faza 4 — investigații și status local

**Dată inspecție:** 29/12/2026  
**Producție:** neschimbată (doar SELECT)  
**Import OCR 694:** neexecutat  
**Faza 5:** neîncepută  
**Checkpoint-uri păstrate:** Faza 1 `06b471a`, Faza 2 `049fee9`, Faza 3 `81c305d`, Faza 3B `39533e7`, Faza 3 finală `1d895bf`

Acest document reconciliază baseline-ul istoric cu producția live și rezumă acoperirea flotei, autoritățile, acuratețea OCR, importul dry-run și ciclul de viață OCR. Matricea sanitizată este în `fleet-coverage-matrix.json`. Rapoartele nu conțin nume, contacte, numere de licență, plăcuțe, adrese, VIN-uri, check code-uri, conturi sau ID-uri de document.

## 1. Reconciliere producție vs baseline istoric

| Indicator | Baseline istoric | Live 29/12/2026 | Status |
|---|---:|---:|---|
| Documente shadow procesate | 831 | 831, toate încă actuale și cu fișier | confirmat |
| Candidați import OCR pregătiți | 694 | 694 nonempty în shadow; dry-run live reclasificat | confirmat ca istoric; setul „safe” actual este altul |
| Documente fără câmpuri extrase utile | 137 | 137 în shadow | confirmat |
| Seturi admin-confirmed | 263 | 263 | confirmat |
| Seturi OCR | 664 | 664 rânduri; 615 cu câmpuri nonempty live | confirmat pe rânduri |
| Seturi officially verified | 0 | 0; stratul lipsește | confirmat |
| Șoferi | — | 140, 0 șterși | nou |
| Vehicule | — | 120, 114 nesterse | nou |
| Joburi OCR | — | 1608 | nou |
| Joburi auto-review | — | 73 | nou |

Sursa live: host producție `ruskhucrvjvuuzwlboqn.supabase.co`, SELECT. Artefact: `production-reconciliation.json`.

## 2. Acoperire flotă

Toți cei 140 de șoferi și 120 de vehicule au fost analizați, inclusiv approved/active, pending, draft, inactive, fără documente, fără vehicul, cu mai multe vehicule, profil incomplet, documente expirate și fotografii lipsă.

| Grup | Număr |
|---|---:|
| approved_active | 100 |
| pending_or_unapproved | 40 |
| status approved / draft / pending_approval / inactive | 100 / 28 / 7 / 5 |
| suspended observat | 0 |
| șoferi fără vehicul / 1 vehicul / 2+ | 32 / 107 / 1 |
| șoferi fără documente | 27 |
| approved_active fără dovezi obligatorii | 0 |
| approved_active cu dovezi obligatorii expirate | 3 |
| vehicule live fără slot lateral țintă | 114 |
| vehicule live fără nicio poză live | 48 |
| ani vehicule live | doar 2023–2026 |

Cazuri de contrast, fără a limita analiza: rândul TfL pending `D-f29494cc75` (referință operațională VL-00138) este în matrice. CASE-DRV-001 nu a fost izolat ca un singur rând fără PII; acoperirea este pe întreaga flotă.

Goluri de profil: DOB lipsă 132, adresă 125, date bancare 125, poză profil lipsă 11, poză neaprobată 61, operator licence 139.

Configurația live `required_documents` pentru Vantage Lane: 5 documente șofer + 4 documente vehicul obligatorii; counterpart opțional; hire opțional; pozele vehicul încă opționale în DB. Driver App cerea anterior counterpart obligatoriu și sloturi interior_front/interior_rear.

## 3. Autorități și layout-uri

Autoritățile reale, separate șofer / vehicul, din OCR shadow pe documentele originale clasificate:

**PCO / driver licence (111):** TfL 85, Hertsmere 16, Castle Point 3, Reigate and Banstead 1, Surrey Heath 1, nerezolvat 5.

**PHV (112):** TfL 81, Hertsmere 16, Castle Point 4, Surrey Heath 1, Reigate and Banstead 1, nerezolvat 9.

Coloana live `issuing_authority` este murdară și nu trebuie folosită ca inventar: PCO TfL 20 / Hertsmere 16 / Castle Point 1 / Other 9 / unclear 46 / missing 19.

Layout-uri observate, fără a aplica regulile unui consiliu altuia:

- TfL driver certificate, TfL driver badge, TfL PHV
- Hertsmere driver paper, Hertsmere driver certificate, Hertsmere badge, Hertsmere PHV
- Castle Point restricted driver, Castle Point restricted PHV, Castle Point operator licence
- Surrey Heath driver, Surrey Heath PHV
- Reigate and Banstead driver, Reigate and Banstead PHV
- DVLA photocard, DVLA electronic counterpart
- MOT VT20
- V5C keeper, vehicle details, keeper+vehicle
- asigurări: Nelson certificate, Haven certificate, Zego/Wakam-INSHUR, Haven schedule cu Intact
- hire agreement, permission letter
- unknown / wrong document / unreadable

Asigurători identificați în shadow: Nelson 59, Haven 33, INSHUR 3. Schedule-ul Haven inspectat numește Intact ca asigurător. Layout-urile nu sunt interschimbabile.

## 4. Acuratețe OCR față de documentele originale

Metoda: 210 originale descărcate read-only în afara Git; layout-urile rare inspectate individual; eșantioane din layout-urile comune; referința este documentul original, nu OCR-ul anterior. Shadow-ul a fost reutilizat; batch-ul 831 nu a fost reluat.

Eșantion vizual de referință: 33 documente structurate inspectate câmp-cu-câmp pe originale, plus 8 identity / 8 address / 8 bank. Ținta 99% **nu** este susținută. Incertitudinea este mare: eșantionul nu este un recensământ al celor 831, iar layout-urile rare au n=1.

Exemple de clasificare pe originale, fără PII:

| Observație | Clasificare |
|---|---|
| TfL PCO: expiry extras ca dată de emitere pe un certificat inspectat | incorrect |
| TfL PHV: expiry extras ca start date pe un certificat inspectat | incorrect |
| TfL PCO: adresă extrasă din textul „Please note…” | false extraction |
| Castle Point driver: adresă = eticheta formularului | false extraction |
| Reigate driver: adresă = biroul consiliului | incorrect |
| MOT: număr test diferit de cel tipărit pe un certificat; alt MOT corect | incorrect / correct |
| MOT: mileage tipărit, neextras pe eșantioane inspectate | missing |
| Photocard: categoriile de pe față, neextrase | missing |
| V5C: fuel `CAR` deși originalul arată alt combustibil | false extraction |
| Badge TfL: expiry tipărit, neextras | missing |
| Zego certificate: perioadă tipărită, neextrasă | missing |
| Slot MOT cu V5C, slot insurance cu captură Google, slot PCO cu operator licence | wrong document |
| Imagine neagră | unreadable, extracție goală corectă |
| Identity/address/bank: photocard, pașaport, V5C sau statement cu tranzacții/solduri | acoperire de slot, nu verificare oficială |

Pe eșantionul critic inspectat, mai multe câmpuri critice au fost corecte (autoritate, multe expiry-uri council, MOT test pe un certificat de control). Asta nu autorizează o rată globală.

Corecții parser locale, doar unde originalul a demonstrat problema: adresă falsă, fuel necunoscut, expiry egal cu issue/start, MOT test 12 cifre, mileage MOT, categorii photocard, perioadă insurance From/To. Nu s-a creat un al doilea pipeline. Nu s-a reimportat producția.

## 5. Layout-uri nesuportate sau fragile

- unknown_template shadow: 57 documente; extraction UNKNOWN_TEMPLATE 73
- wrong_document: 34
- unreadable: 16
- missing_page V5C: 16
- pco-generic / insurance-generic / insurance-schedule
- permission letter folosit ca hire
- badge-only în slotul de certificat PCO
- V5C doar pagina keeper sau doar vehicle details
- identity/address/bank: fără OCR producție; originalele amestecă tipuri

## 6. Dry-run import OCR

Artefact: `ocr-import-dry-run.json`  
Import executat: **nu**  
Scrieri producție: **nu**

Reconciliere live: 831 shadow, 263 confirmări, 0 oficial. Clasificare dry-run: protected_confirmation 109, safe 274, review 359, unsupported 89. Cei 694 candidați istorici nu mai sunt un set „safe” după reclasificarea NEEDS_REVIEW / UNKNOWN / MISSING_PAGE.

## 7. Ciclul de viață OCR automat

Producție:

- Trigger SQL `enqueue_document_auto_review` există pe INSERT/UPDATE `file_url`
- Joburi auto-review rămase la 73; ultima actualizare 28/12/2026
- Joburi OCR 1608; 72 `processing` blocate din 25–28/12; toate attempt=1
- Duplicate: 666 documente cu >1 job, maxim 53 joburi/document
- OCR producție doar pe 6 tipuri structurate; identity/address/bank/counterpart/hire/photos au 0 joburi
- Driver App upload nu creează `document_ocr_jobs`
- Upload Admin local lovește producția și pornește auto-review; nu s-a rulat în această fază
- Poller-ul local există, dar Admin local este conectat la producție
- Cont gol: fără documente nu există OCR; onboarding-ul poate începe

Local, după această rulare, unde lipsea:

- prevenire duplicat cât timp un job este `processing` și nu este stale
- retry mărginit la 3 încercări
- job stale marcat failed înainte de retry
- skip dacă `file_url` s-a schimbat în timpul OCR
- `recoverStaleOcrJobs` refuză host-ul producție

Aceste gărzi **nu** au fost executate pe producție. Cele 72 joburi blocate rămân.

Lanțul țintă Upload → version → queue → classification → extraction → evidence → display → driver confirmation → discrepancy → review **nu** funcționează integral în producție. Confirmarea șoferului în Driver App lipsește. Confirmările admin existente sunt păstrate.

## 8. Driver App / Admin — implementat vs rămas

Implementat local, fără teste de scriere pe producție:

- profil onboarding: legal first name, middle names opționale, surname, DOB, email, telefon, adresă, postcod, fotografie
- licensing information colectată din DL/PCO; assessment/submission/review status pe review
- OCR-assisted prefill + confirmare șofer ca declared evidence
- counterpart opțional; photocard UK acoperă identity
- sloturi poze Front / Rear / Side / Interior în Driver App și Admin
- pozele interior existente rămân interior, nu sunt redenumite side
- upload interior nou scrie încă `interior_front` pentru compatibilitate
- upload UX: cameră/galerie/fișier, preview, progress, retry, erori, înlocuire, PDF multi-pagină, validare conținut, orientare, quality
- HEIC/HEIF: Admin OCR conversion verificată; Driver App respins până la conversie verificată pe client
- trigger OCR pe upload existent: Admin kick + trigger `file_url`; Driver App nu creează al doilea pipeline
- cont gol / fotografie: fără OCR

Rămas / blocat:

- enforcement poză profil înainte de activare = Faza 5
- migrările `middle_name`, sloturi foto și RLS declared pentru șofer: pregătite, neaplicate
- citirea `document_field_sets` de către șofer rămâne staff-only până la migrarea RLS
- specimen images
- teste write-based: izolare indisponibilă
- build nativ iOS/Android neverificat în această rulare
- V5C multi-poză dincolo de un `file_url` rămâne limitat; PDF multi-pagină este calea disponibilă

## 9. Mediu și restricții

Admin local și Driver App local folosesc același Supabase de producție. Testele de scriere au fost oprite. Nu s-a scris CASE-DRV-001 și niciun șofer real. Nu s-a restaurat `.env.development.local`. Nu s-a folosit Postra MCP.

Politica de vechime: azi 29/12/2026, lookback 3, ani 2023–2026. Migrarea urgentă rămâne pregătită și neaplicată.

## 10. Status

Faza 4: **IN PROGRESS / implementare locală avansată, neacceptată**. Investigațiile 1–3 sunt încheiate. Cerințele de onboarding care se pot face fără scrieri în producție sunt implementate local. Testele write-based rămân blocate de lipsa izolării. Faza 5 nu a început.
