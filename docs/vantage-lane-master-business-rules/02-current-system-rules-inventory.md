# 02 — Inventar reguli de sistem actuale

**Rol:** registrul unic de reguli operaționale. Toate celelalte fișiere trimit aici.  
**Data:** 28/12/2026. Producție read-only.  
**Total reguli:** 128 (`VL-BR-001` … `VL-BR-128`).  
**Reguli confirmate de business:** 37 (`VL-BR-001` … `VL-BR-037`).

O regulă poate avea status de business CONFIRMED și implementare CONFLICTING. Ambele se înregistrează.

## Legendă clasificare implementare

| Cod | Semnificație |
|---|---|
| CONFIRMED | Decizie de business aprobată. Nu este clasificare de implementare. |
| CONSISTENT | Componentele inspectate aplică aceeași regulă. |
| CONFLICTING | Componentele nu aplică aceeași regulă. |
| MISSING | Regula cerută sau necesară nu există în implementare. |
| DECISION REQUIRED | Nu există încă o decizie de business confirmată. |
| UNVERIFIED | Nu s-a putut verifica pe mediul relevant. |

Câmpurile pentru fiecare regulă: ID, domeniu, descriere, Admin frontend, Admin backend, DB, Driver App, automatizare, configurare, producție vs local, contradicții, comportament final recomandat, aprobare business, fișiere, obiecte DB, teste de regresie, clasificare.

---

## A. Reguli confirmate VL-BR-001 … VL-BR-037

### VL-BR-001 — Fără restricție generală cu 7 zile înainte de expirare
- Domeniu: expirare
- Descriere: șoferul nu este restricționat general cu 7 zile înainte de expirare.
- Admin frontend: nicio restricție de 7 zile observată.
- Admin backend: nicio regulă de 7 zile.
- DB: nicio funcție de restricție la T-7.
- Driver App: go online verifică documente deja expirate, nu T-7.
- Automatizare: reminder-ele, chiar oprite, nu restricționează.
- Configurare: absentă.
- Producție vs local: consistent absent.
- Contradicții: niciuna față de decizia confirmată.
- Recomandat: păstrează absența restricției generale; verificarea pe rezervare viitoare este VL-BR-036, nu T-7.
- Aprobare: CONFIRMED
- Fișiere: audit `13`, `21`
- DB: —
- Teste: șofer cu document care expiră în 6 zile rămâne eligibil dacă restul e ok.
- Clasificare: CONFIRMED + CONSISTENT

### VL-BR-002 — Reminder-e 30, 15, 7 și 1 zi
- Domeniu: expirare / notificări
- Descriere: reminder-e la 30, 15, 7 și 1 zi înainte de termenul efectiv.
- Admin frontend: preview `DOC_EXPIRY_DAYS = [30, 15, 1]`.
- Admin backend: șabloane automation fără 7 zile.
- DB: `notification_automation_rules.doc_expiry_reminders` config `days_before: [30,15,1]`, `enabled=false` pe toate organizațiile.
- Driver App: șablon email legacy `7-driver-document-expiring.html` în repo Driver App; nu dovedește worker live.
- Automatizare: 27 reguli, toate oprite; niciun cron de expirare documente.
- Configurare: 30/15/1.
- Producție vs local: local tot 30/15/1.
- Contradicții: lipsește 7 zile; regulile nu rulează.
- Recomandat: adaugă 7 zile pe infrastructura existentă; nu crea sistem paralel; nu trimite până la aprobare de pornire.
- Aprobare: CONFIRMED
- Fișiere: `lib/features/communications/automation-templates.ts`; `supabase/migrations/20261114110000_automation_message_templates_v1.sql`
- DB: `notification_automation_rules`, `cron.job`
- Teste: patru reminder-e; fără restricție la T-7; fără duplicate.
- Clasificare: CONFIRMED + MISSING

### VL-BR-003 — Restricție numai după termenul efectiv
- Domeniu: expirare / eligibilitate
- Descriere: restricția începe după termenul efectiv de compliance.
- Admin frontend: listă folosește `can_receive_jobs`; MOT operator-due e avertizat separat.
- Admin backend: approve cere `compliance_status=ok`.
- DB: `driver_compliance_v3` trece `expired` dacă orice rând required are `expiry_date < now()`.
- Driver App: go online blochează documente locale expirate.
- Automatizare: absentă.
- Configurare: expirare certificat, nu MOT operator-due.
- Producție vs local: local calculează MOT operator-due; live compliance nu.
- Contradicții: acceptarea live nu restricționează; termenul MOT efectiv nu e folosit live.
- Recomandat: un termen efectiv = min(expiry document, MOT operațional, PHV, asigurare, vârstă); restricție job, nu dezaprobare automată.
- Aprobare: CONFIRMED
- Fișiere: `lib/compliance/mot-due.ts`; `drivers.columns.tsx`
- DB: `driver_compliance_v3`, `admin_mot_operator_due`
- Teste: document valid azi rămâne eligibil; a doua zi după termen, joburile se opresc.
- Clasificare: CONFIRMED + CONFLICTING

### VL-BR-004 — Reminder-ele nu restricționează documente încă valide
- Domeniu: expirare
- Descriere: reminder-ul este informativ.
- Admin / DB / App: nicio restricție legată de reminder.
- Automatizare: oprită.
- Recomandat: reminder ≠ blocare.
- Aprobare: CONFIRMED
- Teste: după reminder T-15, șoferul încă vede curse dacă e conform.
- Clasificare: CONFIRMED + CONSISTENT

### VL-BR-005 — Restaurare automată după înlocuire conformă
- Domeniu: expirare / eligibilitate
- Descriere: după ce înlocuirea devine conformă, eligibilitatea revine dacă restul e îndeplinit.
- Admin: aprobarea documentului nu schimbă `status` dacă era deja approved.
- DB: view-ul se recalculează la citire.
- Driver App: acceptarea live nu citește view-ul.
- Contradicții: restaurarea nu e autoritativă pe acceptare.
- Recomandat: aceeași funcție de eligibilitate la acceptare și dispatch; upload pending nu restaurează.
- Aprobare: CONFIRMED
- DB: `driver_compliance_v3`; 0 rânduri `replaces_document_id`
- Teste: înlocuire aprobată readuce eligibilitatea; pending nu.
- Clasificare: CONFIRMED + CONFLICTING

### VL-BR-006 — Suspendarea și dezactivarea rămân după restaurare
- Domeniu: status
- Descriere: restaurarea de compliance nu anulează suspend/deactivate.
- Admin: suspend/deactivate setează `is_active=false`, nu resetează neapărat `is_approved`.
- Live: 5 inactive, 0 suspended.
- Recomandat: eligibilitatea cere și cont activ, independent de documente.
- Aprobare: CONFIRMED
- Teste: document reînnoit + cont suspendat = fără joburi.
- Clasificare: CONFIRMED + CONSISTENT parțial (live fără caz suspendat de testat)

### VL-BR-007 — Eșecul de șofer afectează șoferul
- Domeniu: compliance
- Descriere: documentele de șofer expirate/lipsă opresc șoferul.
- DB: `driver_compliance_v3` include documentele required de șofer.
- Recomandat: păstrează efectul la nivel de șofer, pe toate vehiculele.
- Aprobare: CONFIRMED
- Clasificare: CONFIRMED + CONFLICTING pe acceptare (acceptarea nu aplică)

### VL-BR-008 — Eșecul de vehicul afectează doar vehiculul
- Domeniu: compliance
- Descriere: un vehicul neconform nu blochează alt vehicul conform.
- DB: required auto × `total_vehicles`; 1 șofer cu 7 vehicule.
- Driver App: oferte cer un vehicul `active` potrivit, nu compliance pe vehicul.
- Recomandat: eligibilitate pe perechea șofer+vehicul.
- Aprobare: CONFIRMED
- Teste: două vehicule, unul expirat; cursele pe vehiculul conform rămân posibile.
- Clasificare: CONFIRMED + CONFLICTING

### VL-BR-009 — V5C paginile 2 și 3 obligatorii
- Domeniu: documente
- Admin: review pe un fișier `v5c_logbook`.
- Driver App: un upload.
- OCR shadow: `missing_page` 16.
- Recomandat: fără paginile 2 și 3, documentul nu e complet.
- Aprobare: CONFIRMED
- Clasificare: CONFIRMED + CONFLICTING

### VL-BR-010 — Formate acceptate V5C
- Domeniu: documente / upload
- Descriere: un PDF, două poze clare sau o poză cu ambele pagini.
- Driver App: un fișier; fără multi-foto.
- Recomandat: cele trei forme; fără upload duplicat.
- Aprobare: CONFIRMED
- Clasificare: CONFIRMED + MISSING

### VL-BR-011 — Ghiduri vizuale de upload
- Domeniu: upload
- Driver App: text, fără imagini; fără preview document înainte de submit.
- Recomandat: Document Standards & Upload Guides versionate; fără imagini generate în această fază.
- Aprobare: CONFIRMED
- Clasificare: CONFIRMED + MISSING

### VL-BR-012 — Exemplul PCO arată licența, nu doar badge-ul
- Domeniu: upload
- Driver App: `pco_licence` descris greșit ca „Private Hire Operator licence”.
- Recomandat: specimen licență pe autoritate; badge separat dacă e cerut.
- Aprobare: CONFIRMED
- Clasificare: CONFIRMED + MISSING

### VL-BR-013 — Politica 4 ani de la 01/01/2027
- Domeniu: vehicul / vârstă
- Implementare: `max_age_years=3`; CHECK `year >= year(now())-3`; Admin hardcode 3.
- Recomandat: de la 01/01/2027, 4 ani calendaristici; 2027 acceptă 2023–2027.
- Aprobare: CONFIRMED
- Clasificare: CONFIRMED + MISSING

### VL-BR-014 — Până la 31/12/2026 ani 2023–2026
- Domeniu: vehicul / vârstă
- Live: years view 2023–2026; vehicule 2023:23, 2024:27, 2025:43, 2026:21.
- Aprobare: CONFIRMED
- Clasificare: CONFIRMED + CONSISTENT

### VL-BR-015 — Cursă BMW 7 Series poate primi i7 compatibil
- Domeniu: compatibilitate
- DB oferte: dacă `booking_legs.vehicle_model_id` e setat, cere `v.model_id` exact.
- Identitate: i7 rămâne i7.
- Recomandat: tabel de compatibilitate separat; coordonare Cristi pentru id-urile de booking.
- Aprobare: CONFIRMED
- Clasificare: CONFIRMED + CONFLICTING

### VL-BR-016 — EQS rămâne Executive
- Catalog live: `mercedes-eqs` / executive / electric.
- Aprobare: CONFIRMED
- Clasificare: CONFIRMED + CONSISTENT

### VL-BR-017 — EQS nu substituie S-Class
- EQS Executive, S-Class Luxury; matching pe categorie nu amestecă.
- Aprobare: CONFIRMED
- Clasificare: CONFIRMED + CONSISTENT pe datele operaționale; booking customer-facing UNVERIFIED aici

### VL-BR-018 — Full electric identificat independent de categorie
- DB: `vehicle_models.is_electric`; `vehicles` nu are fuel.
- Live: 11 înregistrate / 6 active după model.
- Recomandat: flag/fuel verificat pe vehicul, comparat cu V5C.
- Aprobare: CONFIRMED
- Clasificare: CONFIRMED + CONFLICTING

### VL-BR-019 — Fără categorii electrice noi pentru clienți
- Perimetru operațional: neschimbat.
- Aprobare: CONFIRMED
- Clasificare: CONFIRMED + CONSISTENT în această fază

### VL-BR-020 — Contor = documente actualmente conforme
- Admin overview: 5+4; fleet include alte poziții.
- DB: approved istoric + expired pe rânduri.
- Recomandat: required / approved / compliant / missing / expired / pending / exempt / official, pe documentul curent.
- Aprobare: CONFIRMED
- Clasificare: CONFIRMED + CONFLICTING

### VL-BR-021 — Păstrarea OCR și confirmărilor
- Shadow 831; confirmări 262; această fază nu a resetat.
- Aprobare: CONFIRMED
- Clasificare: CONFIRMED + CONSISTENT

### VL-BR-022 — Reutilizarea automatizărilor existente
- Există `notification_automation_rules`, enqueue Admin, OneSignal/email în backend-uri.
- Recomandat: pornește și completează, nu dubla.
- Aprobare: CONFIRMED
- Clasificare: CONFIRMED + CONSISTENT ca infrastructură; MISSING ca rulare

### VL-BR-023 — Securitate și RLS amânate
- Riscurile rămân: acceptare `anon`, bucket-uri publice, secret cron.
- Aprobare: CONFIRMED
- Clasificare: CONFIRMED + CONSISTENT ca decizie de fază

### VL-BR-024 — Componente customer-facing excluse
- Neinspectate în această fază.
- Aprobare: CONFIRMED
- Clasificare: CONFIRMED + CONSISTENT

### VL-BR-025 — Catalog comercial confirmat
- Live 19 modele, toate active, matching confirmat.
- Admin: listă statică `lib/vehicles/catalog.ts` aliniată.
- Aprobare: CONFIRMED
- Clasificare: CONFIRMED + CONSISTENT

### VL-BR-026 — Nouă culori confirmate
- DB: black, white, silver, grey, blue, green, brown, champagne, red — toate active.
- Folosite: black 105, grey 6, silver 2, blue 1.
- Admin unele ecrane: `Gray`, yellow/orange în mapări locale.
- Aprobare: CONFIRMED
- Clasificare: CONFIRMED + CONSISTENT în DB; CONFLICTING etichetă UI (vezi VL-BR-055)

### VL-BR-027 — Model din catalog, categorie derivată
- Driver App: catalog `driver_app_vehicle_catalog`.
- Live: 0 mismatch `vehicles.category_id` vs `vehicle_models.category_id`.
- Aprobare: CONFIRMED
- Clasificare: CONFIRMED + CONSISTENT

### VL-BR-028 — Luxury general: orice Luxury eligibil
- Oferte: `vehicle_model_id` null → potrivire categorie.
- Aprobare: CONFIRMED
- Clasificare: CONFIRMED + CONSISTENT

### VL-BR-029 — Cursă S-Class cere S-Class compatibil
- Dacă booking-ul setează modelul S-Class, ofertele cer model exact.
- Depinde de identificatorii de booking customer-facing, neinspectați.
- Aprobare: CONFIRMED
- Clasificare: CONFIRMED + CONSISTENT condiționat; UNVERIFIED pe contractul de booking client

### VL-BR-030 — Identitatea vehiculului rămâne exactă
- `vehicles.model_id` păstrează modelul real, inclusiv i7/EQS.
- Aprobare: CONFIRMED
- Clasificare: CONFIRMED + CONSISTENT

### VL-BR-031 — Hybrid/PHEV nu e automat full electric
- Catalog: doar i5, i7, EQE, EQS, EQV sunt `is_electric=true`.
- Fără verificare V5C.
- Aprobare: CONFIRMED
- Clasificare: CONFIRMED + CONSISTENT pe catalog; UNVERIFIED pe combustibil real

### VL-BR-032 — Keeper diferit nu e eșec automat
- Nicio regulă live de blocare pe keeper.
- Aprobare: CONFIRMED
- Clasificare: CONFIRMED + CONSISTENT

### VL-BR-033 — V5C nu e dovadă de proprietate
- Hire agreement opțional; 50 aprobate.
- Aprobare: CONFIRMED
- Clasificare: CONFIRMED + CONSISTENT ca principiu; autorizarea rămâne DECISION (VL-BR-080)

### VL-BR-034 — OCR match ≠ verificare oficială
- Straturi: declared 806, ocr 663, confirmed 262, official 0.
- Aprobare: CONFIRMED
- Clasificare: CONFIRMED + CONSISTENT

### VL-BR-035 — Alerte booking nou phone/SMS/WhatsApp păstrate
- Admin are buton WhatsApp; nu s-au modificat alertele.
- Live neschimbat în această fază.
- Aprobare: CONFIRMED
- Clasificare: CONFIRMED + UNVERIFIED ca livrare live

### VL-BR-036 — Rezervare viitoare: compliance pe toată durata
- Live: 0 curse viitoare asignate; nicio verificare `as_of=service_end`.
- Oferte expun `hours_requested`, `days_requested`, `booking_end_at`, fără a le folosi la compliance.
- Aprobare: CONFIRMED
- Clasificare: CONFIRMED + MISSING

### VL-BR-037 — Fără anulare automată a rezervărilor existente
- Nicio anulare automată observată; această fază nu a anulat nimic.
- Aprobare: CONFIRMED
- Clasificare: CONFIRMED + CONSISTENT

---

## B. Profil și înregistrare VL-BR-038 … VL-BR-050

### VL-BR-038 — Prenume și nume obligatorii la signup
- Domeniu: profil
- DB: `drivers.first_name`, `drivers.last_name` NOT NULL.
- App: signup. Admin: vizibile/editabile.
- OCR poate extrage nume; nu creează profilul.
- Recomandat: rămân obligatorii; mapare forenames/surname pentru raportare.
- Aprobare: implicit operațional; câmpurile extra sunt DECISION
- Fișiere: Driver App signup; `create_driver_onboarding`
- Clasificare: CONSISTENT

### VL-BR-039 — Middle name / forenames
- Domeniu: profil
- DB: nicio coloană `middle_name` pe `drivers`.
- OCR extrage forenames; nefolosit ca profil.
- Recomandat: câmp forenames, fără a rescrie confirmările.
- Aprobare: DECISION REQUIRED — VL-DEC-002
- Clasificare: MISSING + DECISION REQUIRED

### VL-BR-040 — Date of birth
- Domeniu: profil
- DB: `driver_profile_extended.date_of_birth`; 8/139 completat; 15 profiluri extinse.
- App: settings, nu onboarding (`PersonalInfoSection.tsx`).
- Admin: registru.
- OCR din permis, nepreluat automat.
- Legal/reporting: necesar pentru registrul TfL; obligativitatea la activare nu e confirmată.
- Aprobare: DECISION REQUIRED — VL-DEC-003
- Clasificare: CONFLICTING + DECISION REQUIRED

### VL-BR-041 — Email și telefon
- DB: `drivers.email`, `drivers.phone` (phone NOT NULL).
- App: signup + settings. Admin: da.
- Clasificare: CONSISTENT

### VL-BR-042 — Adresă rezidențială și postcod
- DB: `driver_profile_extended.home_address`; proof_of_address ca document.
- App: settings opțional în practică; document obligatoriu.
- Duplicat: document + settings.
- Aprobare: DECISION REQUIRED — VL-DEC-001
- Clasificare: CONFLICTING + DECISION REQUIRED

### VL-BR-043 — Poză de profil
- App onboarding: obligatorie, crop 1:1.
- DB: `drivers.profile_photo_url`, `profile_photo_status`; document `profile_photo` 1 pending.
- Activare Admin: nu cere `approved`. Live approved/active: 75 approved, 25 pending.
- Tab profil poate scrie alt loc decât onboarding.
- Aprobare: DECISION REQUIRED — VL-DEC-006
- Clasificare: CONFLICTING + DECISION REQUIRED

### VL-BR-044 — Date bancare vs extras de cont
- DB: `driver_bank_details` (holder, account, sort, bank, iban) 15 rânduri; `bank_statement` required.
- App: document obligatoriu; settings bancare ulterioare.
- OCR parțial.
- Minimizare: dublură operațională.
- Aprobare: DECISION REQUIRED — VL-DEC-004
- Clasificare: CONFLICTING + DECISION REQUIRED

### VL-BR-045 — Număr permis de conducere
- DB: `driver_documents.licence_number`; 78 documente driving_licence au număr; nu există input live structurat în app.
- OCR poate popula.
- Recomandat: câmp structurat confirmat, comparat cu profil.
- Clasificare: CONFLICTING

### VL-BR-046 — Număr licență PCO / PHV driver
- Document `pco_licence` required. OCR extrage număr pe majoritatea.
- App: upload, fără input live dedicat.
- Clasificare: CONSISTENT ca document; CONFLICTING ca structură de profil

### VL-BR-047 — Autoritate emitentă șofer
- DB: `driver_documents.issuing_authority`. PCO: 20 missing, restul buckets TfL 45, Hertsmere 16, Castle Point 1, Other 16, unclear 13.
- Driving licence: 112/113 authority null.
- OCR calitate slabă. Admin poate corecta.
- Recomandat: listă controlată; OCR propune; admin confirmă; unknown = review, nu TfL implicit.
- Clasificare: CONFLICTING

### VL-BR-048 — Licență de operator pe șofer
- DB: coloane `drivers.operator_licence_*`; 1/139 cu număr.
- App: necolectat. `pco_licence` descris greșit ca operator licence.
- Aprobare: DECISION REQUIRED — VL-DEC-010
- Clasificare: MISSING + DECISION REQUIRED

### VL-BR-049 — Chestionar onboarding
- Nu s-a identificat un chestionar operațional obligatoriu în onboarding-ul curent Driver App (5 pași: profil, docs, vehicul, docs auto, review).
- Clasificare: UNVERIFIED / nu e cerință confirmată

### VL-BR-050 — Colectare o singură dată + OCR confirm
- Fluxul cerut nu e implementat. Introducerea manuală rămâne.
- Duplicări: nume/email/telefon; poză; permis ca proof of identity; bancă; adresă; vehicul.
- Recomandat: viitor collect-once; nu se implementează acum.
- Clasificare: MISSING

---

## C. Vehicul, catalog, vârstă, EV VL-BR-051 … VL-BR-069

### VL-BR-051 — Catalog 19 modele operaționale
- DB: `vehicle_models`, `driver_app_vehicle_catalog`, `vehicle_model_catalog` = 19.
- Admin static catalog aliniat.
- Clasificare: CONSISTENT

### VL-BR-052 — Make nu e câmp separat în App
- App umple `make` cu numele modelului.
- Clasificare: CONSISTENT ca practică; UNVERIFIED dacă reporting cere make separat

### VL-BR-053 — Culori din `vehicle_colors`
- FK `vehicles.color_id`. 9 active.
- Clasificare: CONSISTENT

### VL-BR-054 — `vehicle_category_allowed_colors` gol = fără restricție pe categorie
- Live: 0 rânduri. Orice culoare activă e permisă de FK.
- Aprobare: confirmat să nu se introducă restricții noi fără aprobare.
- Clasificare: CONSISTENT

### VL-BR-055 — Normalizare Grey vs Gray
- DB id `grey`, name Grey.
- Admin: `VehicleTable.tsx` drivers mapează `gray`; vehicles UI `gray: Gray`; champagne lipsește pe un tabel.
- OCR V5C acceptă GREY și GRAY.
- Recomandat: id canonic `grey`; afișare Grey; Gray doar alias de comparare.
- Clasificare: CONFLICTING

### VL-BR-056 — Comparare culoare declarată vs V5C vs poze
- Nu există comparație live obligatorie.
- OCR poate semnala mismatch.
- Clasificare: MISSING

### VL-BR-057 — Regula de 3 ani în mai multe locuri
- DB: `vehicle_category_year_rules.max_age_years=3`; view years `generate_series(year-3, year)`; CHECK `vehicles_year_valid`.
- Admin: `app/api/admin/vehicles/route.ts`, `[id]/route.ts`, `AddVehicleModal.tsx`, `VehicleEditModal.tsx`.
- App: `max_age_years` din catalog, fallback 3.
- Până la 31/12/2026 efectul coincide cu VL-BR-014.
- Clasificare: CONSISTENT până la 31/12/2026; CONFLICTING față de VL-BR-013

### VL-BR-058 — Trigger an la orice UPDATE
- `check_vehicle_year BEFORE INSERT OR UPDATE ON vehicles` → `validate_vehicle_year()`.
- Orice update, inclusiv dezactivare/status, revalidează anul. Un vehicul devenit prea vechi poate bloca update-uri operaționale.
- Recomandat: revalidare doar la INSERT sau schimbare year/category; update-urile de status/compliance nu trebuie blocate de vârstă.
- Clasificare: CONFLICTING

### VL-BR-059 — An fabricație vs first registration V5C
- `vehicles.year` integer, tratat ca an model.
- MOT local folosește `v5c_first_registration_date` pentru vârstă autoritate, separat.
- Nu se tratează silențios first registration ca dată de fabricație.
- Aprobare: DECISION REQUIRED — VL-DEC-015
- Clasificare: DECISION REQUIRED + UNVERIFIED legal pentru politica de flotă

### VL-BR-060 — Pregătire rollover 01/01/2027
- Dacă `year-3` rămâne, 2027 ⇒ 2024–2027; 2023 iese. Politica cere 2023–2027.
- Vehicule 2023 live: 23.
- Clasificare: MISSING (implementare 2027) + CONFLICTING dacă nu se schimbă înainte de rollover automat al CHECK-ului calendaristic

### VL-BR-061 — Modele electrice așteptate
- Live: i5, EQE, EQS, i7, EQV `is_electric=true`. i5 și EQV au 0 vehicule înregistrate.
- Clasificare: CONSISTENT pe catalog

### VL-BR-062 — EV înregistrate / aprobate / conforme / eligibile
- Raport dedicat EV lipsește. Numărare posibilă după model, nu după V5C.
- Clasificare: MISSING

### VL-BR-063 — Compatibilitate separată de identitate
- Nu există tabel de compatibilitate comercială.
- Clasificare: MISSING

### VL-BR-064 — Fără substituții extra de model
- Nu există alte substituții live.
- Clasificare: CONSISTENT

### VL-BR-065 — Activare vehicul independentă de șofer
- Vehiculul are `status`. Activarea șoferului nu activează automat fiecare vehicul.
- Compliance-ul combinat contrazice independența la eligibilitate.
- Clasificare: CONFLICTING

### VL-BR-066 — An dropdown Driver App
- `useVehicleOnboarding.ts` / `VehicleForm.tsx` citesc `max_age_years`.
- Clasificare: CONSISTENT cu DB years până la 31/12/2026

### VL-BR-067 — Categorie mismatch respins
- Date live 0 mismatch; nu s-a găsit CHECK DB model/categorie.
- Clasificare: CONSISTENT pe date; MISSING constrângere

### VL-BR-068 — Culori declarate în catalog confirmat, fără extra restricții
- Aprobare: CONFIRMED ca listă; fără extra fără aprobare.
- Clasificare: CONSISTENT

### VL-BR-069 — Capacitate pasageri/bagaje din model, override pe vehicul
- `vehicles.max_passengers/max_luggage`; trigger default din model.
- Clasificare: CONSISTENT

---

## D. Documente VL-BR-070 … VL-BR-091

### VL-BR-070 — Permis de conducere obligatoriu
- `required_documents` required; App required; activare da; expirare da.
- Clasificare: CONSISTENT

### VL-BR-071 — Licență PCO șofer obligatorie
- required; App required; expirare da.
- Clasificare: CONSISTENT

### VL-BR-072 — Proof of identity
- DB required. App: permisul poate acoperi identity (`hasProofOfIdentity`); documents-api marchează covered ca approved local.
- Aprobare: substituția e DECISION dacă rămâne — VL-DEC-017
- Clasificare: CONFLICTING

### VL-BR-073 — Proof of address obligatoriu
- required; App required.
- Clasificare: CONSISTENT

### VL-BR-074 — Bank statement obligatoriu
- required; de regulă fără expirare.
- Clasificare: CONSISTENT ca document; DECISION față de datele structurate (VL-BR-044)

### VL-BR-075 — Electronic counterpart
- DB optional (`20261226120000_electronic_counterpart_optional_v1.sql`).
- App onboarding și tab Documents: obligatoriu.
- 100 aprobate. Shadow 110.
- Aprobare: DECISION REQUIRED — VL-DEC-007
- Clasificare: CONFLICTING + DECISION REQUIRED

### VL-BR-076 — PHV vehicle licence obligatorie
- required; App required.
- Clasificare: CONSISTENT

### VL-BR-077 — Asigurare obligatorie; Hire and Reward explicit
- required. Shadow `insurance_coverage_unclear` 22. Template-uri Nelson, Haven, INSHUR/Wakam, generic, schedule.
- Nu se auto-aprobă acoperire incertă. Text unrelated nu e provider.
- Local eligibility (nedeployat) blochează H&R confirmat false; unverified = review.
- Clasificare: CONFLICTING (live nu verifică H&R)

### VL-BR-078 — MOT obligatoriu, subiect scutire
- required inclusiv când scutirea ar putea aplica. Live cere MOT required.
- Termenul operațional ≠ mereu expiry certificat.
- Clasificare: CONFLICTING

### VL-BR-079 — V5C obligatoriu
- required; un fișier.
- Clasificare: CONSISTENT ca prezență; CONFLICTING pe pagini (VL-BR-009)

### VL-BR-080 — Hire agreement / autorizare vehicul
- optional DB și App. 50 aprobate. Shadow 52.
- Keeper diferit nu e eșec; autorizarea poate fi necesară.
- Aprobare: DECISION REQUIRED — VL-DEC-009
- Clasificare: DECISION REQUIRED

### VL-BR-081 — Patru poze auto
- DB optional (inclusiv Vantage Lane). App onboarding obligatorii. Activare Admin nu le cere.
- 52/100 approved/active fără nicio poză auto aprobată.
- Aprobare: DECISION REQUIRED — VL-DEC-005
- Clasificare: CONFLICTING + DECISION REQUIRED

### VL-BR-082 — DVLA check code
- Nu e colectat operațional ca verificare. Counterpart poate conține check code în OCR, nefolosit oficial. `dvla_licence_checks=0`.
- Aprobare: DECISION REQUIRED — VL-DEC-008
- Clasificare: MISSING + DECISION REQUIRED

### VL-BR-083 — Formate PDF/JPG/JPEG/PNG/HEIC/HEIF
- Onboarding: HEIC redenumit jpg, content-type jpeg, fără conversie pixeli.
- Tab Documents: comportament dirty local; conversie nedovedită pe device.
- Admin OCR local convertește HEIC.
- Clasificare: CONFLICTING + UNVERIFIED end-to-end pe telefon

### VL-BR-084 — Confirmarea câmpurilor valide chiar dacă altă secțiune lipsește
- Principiu OCR: nu bloca câmpuri valide pentru o pagină lipsă; pagina lipsă rămâne excepție.
- Shadow `missing_page` separat de mismatch.
- Clasificare: CONSISTENT pe shadow; App nu cere paginile

### VL-BR-085 — Badge fără expirare tipărită ≠ licență fără expirare
- Review trebuie să ceară documentul de licență.
- Clasificare: CONSISTENT ca principiu de audit; MISSING ghid

### VL-BR-086 — Nu aplica automat regulile TfL altor consilii
- Local MOT are ramuri Hertsmere/Castle Point; live compliance nu.
- Authority murdară.
- Clasificare: CONFLICTING

### VL-BR-087 — Document curent autoritativ
- 0 `replaces_document_id`. Mai multe rânduri pe tip posibile.
- Clasificare: MISSING

### VL-BR-088 — Înlocuire pending nu restaurează
- Compliance rămâne pe approved required.
- Clasificare: CONSISTENT ca efect view; UNVERIFIED end-to-end replace

### VL-BR-089 — Profile photo în afara `required_documents`
- Contor compliance nu o include.
- Clasificare: CONFLICTING față de onboarding

### VL-BR-090 — Tipuri extra: vehicle_schedule, driver_schedule, permission letter
- Apar în App labels / OCR templates; nu sunt în pachetul required VL.
- Clasificare: CONSISTENT ca supporting; UNVERIFIED obligativitate

### VL-BR-091 — Bucket-uri diferite onboarding vs tab Documents
- Onboarding auto → `vehicle-documents`. Tab Documents poate trimite acte auto în `driver-documents`.
- Clasificare: CONFLICTING

---

## E. OCR și verificare oficială VL-BR-092 … VL-BR-099

### VL-BR-092 — Patru straturi declared / OCR / admin-confirmed / officially verified
- DB `document_field_sets.layer`. Official 0.
- Clasificare: CONSISTENT pe existență; MISSING pe official

### VL-BR-093 — OCR nou nu rescrie silențios admin-confirmed
- Cod: contradicția cu confirmed nu rescrie; shadow 404 în production.
- Clasificare: CONSISTENT

### VL-BR-094 — Auto-confirm la încredere ≥ 0.98
- `lib/document-intelligence/service.ts`. Live auto-review approved 35.
- Nu e verificare oficială. Câmpuri critice (autoritate, asigurare, hire) nu ar trebui auto-confirmate.
- Aprobare: calitatea e operațională; politica de auto-confirm pe critice e parte din VL-DEC-012
- Clasificare: CONFLICTING

### VL-BR-095 — Joburi OCR blocate / failed / retry
- Live: completed 1384; skipped 109; failed 42; processing 39. Cel mai vechi processing 25/12/2026.
- Clasificare: CONFLICTING / MISSING recovery operațional

### VL-BR-096 — Verificare oficială înregistrată
- `officially_verified=0`, `dvla_licence_checks=0`, `licence_verifications=0`.
- Câmpuri necesare viitoare: sursă, dată, rezultat, dovezi, valabilitate, administrator.
- Nu se ocolește accesul extern.
- Aprobare: VL-DEC-012
- Clasificare: MISSING

### VL-BR-097 — Shadow local nu e producție
- 831 documente; 331 review; decisions/corrections goale.
- Clasificare: CONSISTENT

### VL-BR-098 — OCR nu completează profilul
- `fillEmptyFields` doar declared pe document.
- Clasificare: CONSISTENT cu starea actuală; MISSING față de fluxul viitor collect-once

### VL-BR-099 — Clasificare template și autoritate
- Shadow templates includ tfl, hertsmere, castle-point, surrey heath, reigate, nelson, haven, inshur-wakam, mot-vt20, v5c.
- Clasificare: CONSISTENT ca inventar OCR; CONFLICTING ca authority live pe documente

---

## F. Status, activare, contoare VL-BR-100 … VL-BR-110

### VL-BR-100 — Activare Admin cere compliance ok
- UI + API `approve/route.ts` cer `compliance_status===ok`, apoi approved/active/is_approved.
- Nu cere poze, DOB, autoritate, MOT operator-due, official.
- Clasificare: CONSISTENT intern; CONFLICTING față de regulile confirmate incomplete în view

### VL-BR-101 — Flag-uri separate
- `status`, `is_active`, `is_approved`, `is_available`, `online_status`, `onboarding_status`, `deleted_at`.
- Nu există un model unic account / compliance / availability / eligibility.
- Clasificare: CONFLICTING

### VL-BR-102 — Go online
- App: `is_active`, `is_approved`, documente expirate locale. Nu cere `can_receive_jobs`.
- Live online: 22.
- Clasificare: CONFLICTING

### VL-BR-103 — Online ≠ compliant; approved ≠ available
- 20 approved/active fără `can_receive_jobs`. 22 online.
- Clasificare: CONFLICTING

### VL-BR-104 — Acces app / hartă live
- Home jobs în spatele approved. Live map: filtru compliance UNVERIFIED ca regulă unică.
- Clasificare: UNVERIFIED pe live map

### VL-BR-105 — onboarding_status nu reflectă aprobarea
- 98 approved cu `review`; 1 completed; 1 complete.
- Clasificare: CONFLICTING

### VL-BR-106 — Contor unic 9/9
- VL required 5+4. Overview Admin 5+4. Alte ecrane diferă.
- Clasificare: CONFLICTING

### VL-BR-107 — Numitor condiționat 8/8 cu scutire MOT
- Live cere tot MOT required. 8/8 nu e implementat.
- Clasificare: MISSING

### VL-BR-108 — Poze și onboarding ca indicatori separați
- Nu sunt contoare separate autoritative.
- Clasificare: MISSING

### VL-BR-109 — Expirarea pe documentul curent
- View numără rânduri expired required, inclusiv neaprobate.
- Clasificare: CONFLICTING

### VL-BR-110 — Contor Admin și Driver App identic
- App calculează local required lists diferite de DB.
- Clasificare: CONFLICTING

---

## G. Eligibilitate și dispatch VL-BR-111 … VL-BR-122

### VL-BR-111 — `driver_compliance_v3.can_receive_jobs`
- Cea mai completă regulă live: activ, aprobat, vehicul, required approved, zero expired required.
- Fără MOT operator-due, autoritate, H&R, model booking, nivel vehicul.
- Clasificare: CONFLICTING față de țintă

### VL-BR-112 — Vizibilitate oferte `driver_job_offers_v2`
- auth.uid, vehicul active, model exact sau categorie, wave, booking CONFIRMED, plată succeeded, pickup ≥ now-1h.
- Fără compliance, fără online.
- Clasificare: CONFLICTING

### VL-BR-113 — `driver_app_vehicle.can_receive_jobs`
- active + an valid + cel puțin un document auto aprobat.
- Clasificare: CONFLICTING

### VL-BR-114 — Acceptare live `driver_accept_job(p_leg_id, p_driver_id)`
- SECURITY DEFINER. Dacă `p_driver_id` e trimis, nu leagă `auth.uid()`, nu verifică approved/compliance/vehicul. UPDATE fără `assigned_vehicle_id`. App folosește această semnătură. EXECUTE pentru anon și authenticated.
- Overload 3-arg verifică `driver_app_vehicle.can_receive_jobs`, tot fără a lega identitatea.
- Securitate amânată ca remediere; regula de business de eligibilitate rămâne încălcată.
- Clasificare: CONFLICTING

### VL-BR-115 — `driver_job_eligibility` autoritativ
- Absent în producție. Migrare locală nedeployată. Local încă folosește model exact și compliance combinat pe șofer.
- Clasificare: MISSING

### VL-BR-116 — Dispatch Admin
- Local: `evaluateDriverJobEligibility`; dacă RPC lipsește, fallback `can_receive_jobs`.
- Deploy Render UNVERIFIED.
- Clasificare: CONFLICTING + UNVERIFIED live

### VL-BR-117 — Vehiculul ofertei = vehiculul acceptării
- Oferta alege un vehicul; acceptarea app nu salvează `assigned_vehicle_id`.
- Clasificare: CONFLICTING

### VL-BR-118 — Wave dispatch
- `job_offer_wave_allows_driver` la oferte și acceptare.
- Clasificare: CONSISTENT

### VL-BR-119 — Acceptare concurentă
- Overload app: check apoi UPDATE fără predicat `assigned_driver_id IS NULL`. Overload 3-arg folosește FOR UPDATE.
- Netestat pe rezervări reale.
- Clasificare: CONFLICTING

### VL-BR-120 — Eligibilitate în backend notificări
- `/Users/kkk/Cursor-Projects/Back End Notification/backend-notifications/.../driver-eligibility.service.ts` apelează `driver_job_eligibility`.
- RPC absent live ⇒ targeting-ul de alerte job poate eșua sau exclude pe toți, dacă acest backend e cel live.
- Instanța deployată UNVERIFIED.
- Celălalt backend CascadeProjects tratează evenimente booking/driver, fără acest RPC.
- Clasificare principală: UNVERIFIED (deploy live); CONFLICTING dacă acest backend este cel din producție

### VL-BR-121 — Online obligatoriu pentru rezervări avans
- Ofertele live nu cer online. Nu se inventează politică nouă.
- Aprobare: DECISION REQUIRED — VL-DEC-014
- Clasificare: DECISION REQUIRED

### VL-BR-122 — Manual dispatch aceeași regulă ca acceptarea
- Țintă confirmată implicit de o singură eligibilitate; azi fallback diferit.
- Clasificare: CONFLICTING

---

## H. Expirare, notificări, rezervări viitoare VL-BR-123 … VL-BR-128

Notă: VL-BR-001…006 și 036–037 acoperă deja confirmările. Completări:

### VL-BR-123 — Dată calendaristică inclusivă Europe/London
- MOT local folosește Europe/London. Compliance view folosește `now()` timestamptz.
- Recomandat: valabil inclusiv în ziua expiry, Europe/London.
- Clasificare: CONFLICTING / UNVERIFIED pe toate căile

### VL-BR-124 — Notificare după expirare cu motiv exact
- App go online arată documentele expirate. Nu există worker live de expirare.
- Clasificare: MISSING

### VL-BR-125 — Reutilizare canale: Admin enqueue, OneSignal, email, inbox
- Backend notificări: push OneSignal, email Resend pentru document expiring, preferințe, retry, idempotency.
- Nu s-a trimis nimic în această fază.
- Clasificare: CONSISTENT ca infrastructură; MISSING ca automatizare expirare pornită

### VL-BR-126 — Admin identifică rezervări viitoare la risc
- Raport upcoming bookings există; fără flux „at risk compliance” verificat.
- Nu se anulează automat. Nu se modifică booking-ul client.
- Clasificare: MISSING

### VL-BR-127 — Tipuri serviciu hourly/daily/return/multi-leg
- Oferte expun ore/zile/return; compliance nu evaluează intervalul.
- Clasificare: MISSING

### VL-BR-128 — Autoritate șofer vs vehicul vs operator; subcontractare
- Raport subcontracted bookings există în catalog Admin.
- Nu se presupune că vehicule non-TfL pot fi dispecerizate sub licența operator VL.
- Compatibilitate autoritate neimpusă la acceptarea live.
- Aprobare: VL-DEC-019, VL-DEC-020 pentru dispatch non-TfL; obligațiile legale nu sunt opționale.
- Clasificare principală: DECISION REQUIRED (secundar UNVERIFIED pe legalitatea dispatch-ului non-TfL)

---

## Numărători de clasificare (implementare)

Numărătoarea folosește **clasificarea principală** de implementare. Statusul CONFIRMED de business este separat (37 reguli). Unele reguli au și o etichetă secundară DECISION REQUIRED; aceea nu se numără de două ori.

| Clasificare principală | Count | ID-uri |
|---|---|---|
| CONSISTENT | 47 | 001, 004, 006, 014, 016, 017, 019, 021, 022, 023, 024, 025, 027, 028, 029, 030, 031, 032, 033, 034, 037, 038, 041, 051, 052, 053, 054, 061, 064, 066, 068, 069, 070, 071, 073, 074, 076, 084, 085, 088, 090, 092, 093, 097, 100, 118, 125 |
| CONFLICTING | 50 | 003, 005, 007, 008, 009, 015, 018, 020, 026, 040, 042, 043, 044, 045, 046, 047, 055, 057, 058, 065, 067, 072, 075, 077, 078, 079, 081, 083, 086, 089, 091, 094, 095, 099, 101, 102, 103, 105, 106, 109, 110, 111, 112, 113, 114, 116, 117, 119, 122, 123 |
| MISSING | 23 | 002, 010, 011, 012, 013, 036, 039, 048, 050, 056, 060, 062, 063, 082, 087, 096, 098, 107, 108, 115, 124, 126, 127 |
| DECISION REQUIRED | 4 | 059, 080, 121, 128 |
| UNVERIFIED | 4 | 035, 049, 104, 120 |
| **Total** | **128** | VL-BR-001 … VL-BR-128 |

CONFIRMED business: 37. Implementarea lor: CONSISTENT 21, CONFLICTING 9, MISSING 6, UNVERIFIED 1.

Etichete secundare DECISION REQUIRED, deja numărate în altă clasificare principală: 039, 040, 042, 043, 044, 048, 075, 081, 082.
