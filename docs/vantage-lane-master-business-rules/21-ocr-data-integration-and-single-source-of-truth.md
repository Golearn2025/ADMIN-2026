# 21 — Integrarea datelor OCR și sursa unică de adevăr

**Fază:** investigație read-only, 28/12/2026.  
**Nu modifică:** producția, OCR shadow, `decisions.json`, `corrections.json`, confirmările administrator, fișierele `00`–`20`.  
**Nu s-a rulat:** rescan OCR, migrare, deploy, commit, push.  
**Producție inspectată:** Supabase `VL NEW` (`ruskhucrvjvuuzwlboqn`), Management API, fără secrete și fără PII.  
**Admin inspectat:** checkout local = GitHub `main` `3df063e`. Ultimul Render confirmat: `63fa485`. Deploy-ul live curent rămâne **UNVERIFIED**.  
**Website / Customer App / pricing / booking UX:** neinspectate.

Acest fișier răspunde la suspiciunea că OCR și Document Intelligence au extras câmpuri, dar rezultatele nu sunt legate unitar de Admin → Drivers → Driver Profile → Documents și de restul operațiunilor.

---

## 0. Verdict scurt

OCR **nu** este conectat complet la Driver Profile → Documents.

Există date OCR în producție (`document_field_sets.ocr_extracted` = 663) și confirmări administrator (`admin_confirmed` = 262). Driver Profile poate citi OCR prin `/api/admin/drivers/[id]/document-compliance`. Documents Centre, rapoartele TfL live și coloanele `driver_documents` / `vehicle_documents` **nu** folosesc aceeași rezolvare.

Rezultatele OCR locale îmbunătățite (shadow 831, template 3b/3c, counterpart, hire) **nu** au fost transferate în producție. Commit-ul de cod OCR pe GitHub **nu** mută datele extrase.

Administratorul vede câmpuri structurate doar pentru 7 tipuri din catalog. Identity, address, bank, counterpart și hire rămân preview + status. Corecția „o dată, peste tot” **nu** există azi: există cel puțin trei căi de editare care scriu tabele diferite.

---

## 1. Medii și checkpoint-uri

| Checkpoint | Ce este | Ce conține pentru afișarea frontend |
|---|---|---|
| `1fa41c6` | checkpoint OCR Phase 3C, fără scrieri în producție | Driver Profile folosește `useDocumentCompliance` + `UnifiedDocumentReview` + `DocumentDossier`. Documents API citește doar `declared` + `admin_confirmed`. Shadow local. |
| `86245a4` | fix: counterpart/hire nu mai cer corecție admin obligatorie | Aceeași UI de dossier ca `3df063e`. Catalogul include `mot_test_number` și câmpuri extra de asigurare. |
| GitHub `main` `3df063e` | checkout local actual, fără modificări de cod necommise | UI locală: dossier, key information, review structurat, tab Compliance, Documents Centre, Fleet Driver Dossier. Shadow exceptions doar local (`NODE_ENV !== production`). |
| Render confirmat `63fa485` | ultimul deploy confirmat; **nu** presupune egal cu GitHub | Document Intelligence exista deja: compliance API, `UnifiedDocumentReview`, tab Compliance. Driver Profile folosea `DocumentTable` + `formatDocumentIdentityLine`, nu dossier-ul actual. Fără `SharedDocumentTable`, fără Fleet Driver Dossier, fără Shadow Exception UI. Catalog fără `mot_test_number`, `insurer`, `underwriter`, `broker`, `permitted_use`, `exclusions`. |

Diferență local vs GitHub: niciuna pe cod. Diferență GitHub vs Render confirmat: mare pe UI documente. Ce rulează acum pe Render după `63fa485`: **UNVERIFIED**.

Commit-urile OCR `1768a08` → `86245a4` sunt pe `main` după `63fa485`. Dacă Render a rămas la `63fa485`, administratorul de producție **nu** vede dossier-ul și key information din `3df063e`. Datele din DB sunt aceleași; se schimbă doar cât de clar sunt afișate.

---

## 2. Studiu de caz: CASE-DRV-001

### 2.1 Identificare

Numele cerut a fost căutat read-only în `drivers`.

| Verificare | Rezultat |
|---|---|
| Potrivire exactă cu cele trei token-uri cerute | 0 |
| Token-ul de prenume cerut, oriunde în nume | 0 |
| Potrivire unică pe ordinea de nume stocată alternativ | 1 |
| Alte potriviri pe aceleași token-uri de nume | 0 |

Numele cerut a fost potrivit cu un singur rând operațional. Ordinea stocată diferă de ordinea cerută. Token-ul suplimentar din cerere nu apare în `first_name`/`last_name`. Încredere: **ridicată** că acesta este singurul candidat operațional; **medie** că token-ul absent este doar nedeclarat în profil. Șoferul este referit mai jos ca **CASE-DRV-001**. Status: approved. Un vehicul activ. Fără poze auto.

Nu se afișează nume, numere de licență, adrese, telefoane, emailuri, VIN, URL-uri sau imagini.

### 2.2 Inventar documente CASE-DRV-001

Toate documentele de mai jos au fișier original încărcat. Status: approved. `mime_type` gol pe toate rândurile inspectate. Nu există `officially_verified`.

| Tip | Fișier | Coloane document | declared | ocr_extracted | admin_confirmed | official | Shadow local |
|---|---|---|---|---|---|---|---|
| driving_licence | da | expiry, licence_number, issuing_authority | 10 câmpuri | 3 câmpuri | 10 câmpuri | nu | da, mai bogat decât producția |
| pco_licence | da | expiry, licence_number, issuing_authority | 8 | 2 | 8 | nu | da |
| electronic_counterpart | da | expiry | nu | nu | nu | nu | da, `UNKNOWN_TEMPLATE`, 0 câmpuri |
| proof_of_identity | da | niciun câmp structurat | nu | nu | nu | nu | nu |
| proof_of_address | da | niciun câmp structurat | nu | nu | nu | nu | nu |
| bank_statement | da | niciun câmp structurat | nu | nu | nu | nu | nu |
| phv_licence | da | expiry, licence_number, issuing_authority | 7 | 7 | 7 | nu | da, plus colour |
| insurance_certificate | da | expiry | 6 | 6 | **nu** | nu | da, 13 câmpuri |
| mot_certificate | da | expiry | 4 | 3 | 4 | nu | da, plus test_result |
| v5c_logbook | da | niciun câmp de catalog pe coloane | 6 | 5 | **nu** | nu | da |
| hire_agreement | da | niciun câmp structurat | nu | nu | nu | nu | **nu** (absent din inventarul shadow al acestui șofer) |
| operator_licence | fără fișier; coloane `drivers` goale | goale | set gol | nu | nu | nu | n/a |
| 4 poze auto | lipsă | — | — | — | — | — | — |

Joburi OCR producție pentru CASE-DRV-001: 12 rânduri `completed` (2 per document structurat). Zero joburi pentru counterpart, identity, address, bank, hire. Zero `document_auto_review_jobs` pentru acest șofer.

Audit: există evenimente `declared`, `ocr_extracted` (`field_key=*`) și `admin_confirmed` (`*`) pe documentele structurate. Insurance și V5C au OCR + declared, fără confirmare.

### 2.3 Câmpuri CASE-DRV-001, strat cu strat

Legendă: D=declared, O=OCR producție, C=admin_confirmed, S=shadow local, F=afișat în review dacă există în catalog și payload, T=key information în tabel.

#### Driving licence

| Câmp | Coloană | D | O | C | Official | S | API compliance | Tabel Documents | Editabil |
|---|---|---|---|---|---|---|---|---|---|
| licence_number | da, aliniat D/C | da | **nu** | da | nu | da | da | da, din C/D/coloană | da |
| forenames / surname | nu | da | nu | da | nu | da | da | nu în tabel | da în review |
| date_of_birth | nu | da | nu | da | nu | nu în shadow | da | nu | da |
| address | nu | da | da | da | nu | da | da | nu | da |
| postcode | nu | da | nu | da | nu | da | da | nu | da |
| issue_date | nu | da | da | da | nu | da | da | nu | da |
| expiry_date | da | da | da | da | nu | da | da | da | da |
| issuing_authority | da | da | nu | da | nu | da | da | parțial | da |
| categories | nu | da | nu | da | nu | nu | da | nu | da |

Producția OCR pentru acest permis **nu** conține numărul de permis. Shadow local îl conține. Confirmarea admin este mai completă decât OCR-ul din producție.

#### PCO driver licence

| Câmp | D | O | C | S | Tabel | Review |
|---|---|---|---|---|---|---|
| licence_number | da | da | da | da | da | da |
| issuing_authority | da | da | da | da | da | da |
| expiry_date | da | **nu** | da | da | da din coloană | da |
| issue_date, address, full_name, forenames, surname | da | nu | da | parțial (shadow: expiry, number, authority) | nu | da |

OCR producție PCO: doar număr + autoritate. Declared/confirmed au și expirarea. View-ul de extracție raportează `mismatch_count=0` pentru că OCR nu are expiry; shadow are expiry.

#### PHV vehicle licence

Declared, OCR producție și confirmed coincid pe 7 câmpuri: number, authority, registration, make, model, issue, expiry. Catalogul mai cere colour, start date, passenger capacity: **goale în producție**. Shadow are și `vehicle_colour`. Tabelul arată number/authority/registration.

#### Insurance

Declared = OCR producție pe 6 câmpuri: policy_number, provider, covered names, covered registrations, hire_and_reward, expiry. **Fără admin_confirmed.** Catalogul cere și certificate_number, insurer, underwriter, broker, policyholder, permitted_use, restrictions, exclusions, policy_start_date: goale în producție. Shadow le are pe majoritatea. Tabelul poate arăta provider / registration / H&R din declared. Review-ul le poate edita; salvarea ar crea confirmed.

#### MOT

Declared/confirmed: registration, test number, test date, expiry. OCR producție: registration, test date, expiry; **fără** mot_test_number. Shadow: plus test_result. `test_result` și `mileage` goale în producție. Tabelul arată date MOT din compliance `motDue` dacă payload-ul e încărcat.

#### V5C

Declared: registration, make, model, colour, keeper name, keeper address. OCR producție: aceleași minus keeper_name. Confirmed: absent. Mismatch view: 2. Shadow: `NEEDS_REVIEW`, `critical_field_mismatch`. first_registration_date, fuel_type, year: goale în producție; shadow are fuel_type la nivel flotă, nu neapărat pe acest rând. first_registration_date lipsește; MOT operator-due TfL/Hertsmere/Castle Point rămâne fără dată V5C.

#### Tipuri fără structură

Identity, address, bank, counterpart, hire: frontend-ul de review cade pe fallback cu `fields: []`. Administratorul vede preview, status, eventual expiry. Datele OCR/declarate **lipsesc ca date**, nu doar ca UI, cu excepția counterpart: shadow local a rulat și a eșuat clasificarea.

### 2.4 Ce se vede efectiv în Driver Profile → Documents pentru CASE-DRV-001

Dacă `document-compliance` răspunde:

- Tabelul arată key information din **confirmed, altfel declared, altfel coloană**. OCR brut **nu** umple tabelul.
- Eticheta data-check poate arăta Confirmed / OCR only / Incomplete / Mismatch.
- Deschiderea unui document structurat încarcă review cu toate câmpurile din catalog, precompletate `confirmed || declared || extracted`.
- Insurance și V5C apar cu valori declared/OCR, neconfirmate.
- Identity/address/bank/counterpart/hire: preview + status.

Dacă `document-compliance` eșuează: fallback fără câmpuri; rămân coloanele din `/api/admin/drivers/[id]`.

Pe Render `63fa485`, același șofer ar fi văzut identity line mai săracă (`formatDocumentIdentityLine`), tot din compliance fields, plus review structurat. Deploy-ul live curent: **UNVERIFIED**.

### 2.5 Distincție date lipsă vs UI lipsă

| Situație | Tip |
|---|---|
| Identity / address / bank fără field sets | date lipsă **și** UI structurată neimplementată |
| Counterpart: fișier da, field sets nu, shadow unknown | date OCR producție lipsă; extracție locală eșuată |
| Hire: fișier da, field sets nu, absent din shadow CASE | date lipsă; extracție hire există doar local pe alte 52 documente |
| DL/PCO: confirmed bogat, OCR producție sărac | date OCR producție incomplete; UI poate arăta confirmed |
| Insurance/V5C neconfirmate | date OCR există; confirmarea lipsește |
| Catalog extra (insurer, fuel_type, MOT result) | date producție lipsă; shadow local le are adesea; UI locală le-ar afișa dacă ar fi în payload |
| Documents Centre listă | date OCR există în DB; API-ul de listă le omite intenționat |

---

## 3. Fluxul de date, urmărit în cod

```
Upload (Driver App / Admin)
  → driver_documents / vehicle_documents (file, status, expiry, licence_number, issuing_authority)
  → document_ocr_jobs
  → OCR producție (până la 26/12/2026) scrie document_field_sets.ocr_extracted
  → fillEmptyFields copiază OCR doar în golurile declared
  → auto-confirm dacă încredere ≥ 0.98 și fără conflict
  → admin review / confirm scrie declared apoi admin_confirmed
  → coloanele licence/expiry/authority sunt patch-uite doar pe calea compliance
  → UI Profile citește details API (coloane) + compliance API (4 straturi)
  → Documents Centre listă citește view + identity declared/confirmed
  → Rapoarte TfL live citesc coloane + admin_confirmed (issue_date), nu OCR
  → MOT due live: admin_best_document_field = confirmed, apoi declared, apoi OCR
```

### 3.1 Fișiere inspectate

| Componentă | Rol actual |
|---|---|
| `DriverDocumentsTab.tsx` | încarcă compliance; mapează rânduri; deschide `UnifiedDocumentReview`; păstrează dialoguri vechi expiry/licence |
| `useDriverDetails.ts` | `GET /api/admin/drivers/[id]` — **fără** field sets / OCR |
| `useDocumentCompliance.ts` | `GET/PATCH/POST` document-compliance — **include** OCR |
| `app/api/admin/drivers/[id]/route.ts` | view `admin_driver_documents_with_reviewer_v4_fix` |
| `app/api/admin/documents/route.ts` | listă Documents Centre; field sets doar `declared` + `admin_confirmed` |
| `lib/document-intelligence/service.ts` | payload 4 straturi, save, confirm, OCR, fillEmptyFields, auto-confirm |
| `compliance.repository.ts` | citește toate straturile pentru un driver |
| `UnifiedDocumentReview.tsx` | editor structurat; OCR vizibil ca alternativă |
| `DocumentDetailsPanel.tsx` / tab Compliance | al doilea editor; draft pornește din **declared**, nu din confirmed |
| `FleetDriverDossier.tsx` | reutilizează `DriverDocumentsTab` |
| Documents Centre | listă fără OCR; review redeschide compliance API |
| Shadow exception UI | doar local; 404 în production |
| TfL `tfl-report-fields` | `pickReportingValue(confirmed, declared)` — fără OCR |
| Reports Centre | view-uri register; licence number din **coloane** |

### 3.2 Verificare: `app/api/admin/documents/route.ts` omite OCR

**Confirmat** pe `63fa485`, `1fa41c6`, `86245a4` și `3df063e`:

```text
.in("layer", ["declared", "admin_confirmed"])
```

`identity_fields` din listă **nu** conține `ocr_extracted`. Consumatorii direcți: căutare Documents Centre, `DocumentsTable`, coloane. Deschiderea review-ului din Documents Centre apelează însă `/document-compliance`, care **include** OCR.

Aceasta **nu** este singura sursă. Driver Profile nu folosește documents route pentru câmpuri; folosește details + compliance.

Efect: un câmp prezent doar în OCR, necompletat în declared, **nu** apare în lista Documents Centre. Poate apărea la deschiderea review-ului, ca `extracted`.

### 3.3 GET compliance scrie

`getDriverCompliancePayload` apelează `ensureDeclaredSet`. Un GET de compliance poate crea sau completa `declared`. Investigația **nu** a apelat acest endpoint. Efectul istoric este vizibil: CASE-DRV-001 are deja seturi declared, inclusiv operator_licence gol.

### 3.4 Alte omisiuni API

| API | OCR | Confirmed | Coloane |
|---|---|---|---|
| `GET /api/admin/drivers/[id]` | nu | nu | da |
| `GET /api/admin/drivers/[id]/documents/driver` | nu | nu | da |
| `GET /api/admin/documents` | nu | da, identity | da |
| `GET .../document-compliance` | da | da | da, prin declared seed |
| `GET .../tfl-report-fields` | nu | da | declared |
| licence/expiry PATCH | nu actualizează field sets | nu | da |
| operator-licence PATCH | nu | nu | coloane `drivers` |

---

## 4. Matrice pe tip de document

Pentru fiecare câmp: DB = există loc de stocare (coloană sau JSON field set). OCR impl. = extracție în cod. OCR date = există valori în producție și/sau shadow. Confirm = UI + strat. Backend = compliance payload. FE show / FE edit = review local `3df063e`. Compl. / Report = consum operațional.

Notațiile: P = producție, L = doar local/shadow, N = nu, Pz = parțial, C = doar dacă e în declared/confirmed.

### 4.1 Driving licence

| Câmp | DB | OCR impl. | OCR date | Confirm | Backend | FE show | FE edit | Compliance | Reporting |
|---|---|---|---|---|---|---|---|---|---|
| licence_number | coloană + JSON | da | P 74 / L 98 | da | da | da | da | contoare pe expiry/status, nu pe număr | register: coloană |
| forenames | JSON | da | P 73 / L 95 | da | da | review | da | nu | nu în weekly live |
| surname | JSON | da | P 72 / L 93 | da | da | review | da | nu | nu |
| date_of_birth | JSON | da | P 95 / L 98 | da | da | review | da | nu | register din profil |
| address | JSON | da | P 92 / L 89 | da | da | review | da | nu | fallback register din confirmed PCO/DL |
| postcode | JSON | da | P 1 / L 102 | da | da | review | da | nu | profil |
| issue_date | JSON | da | P 102 / L 102 | da | da | review | da | nu | register din confirmed |
| expiry_date | coloană + JSON | da | P 103 / L 104 | da | da | da | da | da, expiry | register coloană |
| issuing_authority | coloană; catalog fără existingColumn | da | P 0 / L 106 | da | da | review | da | MOT folosește PCO/PHV | aproape gol pe coloană (1/113) |
| categories | JSON | da | P 1 / L 0 | da | da | review | da | nu | nu |

Lipsă conexiune: OCR producție nu umple authority; shadow local da. Tabelul Profile nu arată DOB/nume.

### 4.2 PCO driver licence

| Câmp | DB | OCR impl. | OCR date | Confirm | Backend | FE show | FE edit | Compliance | Reporting |
|---|---|---|---|---|---|---|---|---|---|
| licence_number | coloană + JSON | da | P 76 / L 102 | da | da | da | da | status/expiry | register **coloană**, nu confirmed |
| issuing_authority | coloană + JSON | da | P 90 / L 104 | da | da | da | da | MOT authority | register coloană |
| full_name | JSON | da | P 0 / L 97 | da | da | review | da | nu | nu |
| forenames / surname | JSON | da | P 0 / L 48 | da | da | review | da | nu | weekly live ia **drivers.first/last**, nu OCR |
| address | JSON | da | P 74 / L 74 | da | da | review | da | nu | fallback confirmed |
| issue_date | JSON | da | P 71 / L 81 | da | da | review | da | nu | confirmed |
| expiry_date | coloană + JSON | da | P 95 / L 104 | da | da | da | da | da | coloană |

### 4.3 PHV vehicle licence

| Câmp | DB | OCR impl. | OCR date | Confirm | Backend | FE show | FE edit | Compliance | Reporting |
|---|---|---|---|---|---|---|---|---|---|
| licence_number | coloană + JSON | da | P 101 / L 100 | da | da | da | da | da | vehicle register coloană |
| issuing_authority | coloană + JSON | da | P 99 / L 101 | da | da | da | da | MOT | coloană |
| vehicle_registration | JSON; seed din `vehicles.license_plate` | da | P 98 / L 98 | da | da | da | da | nu ca eligibility | register: `vehicles.license_plate` |
| make / model | JSON; vehicles.make/model adesea gol | da | P 88–90 | da | da | review | da | nu | register din vehicles, nu V5C/PHV |
| colour | JSON | da | P 0 / L 20 | da | da | review | da | nu | nu |
| issue_date | JSON | da | P 90 / L 97 | da | da | review | da | nu | confirmed |
| licence_start_date | JSON | da | P 0 / L 83 | da | da | review | da | nu | nu |
| expiry_date | coloană + JSON | da | P 86 / L 99 | da | da | da | da | da | coloană |
| passenger_capacity | JSON | da | P 0 / L 80 | da | da | review | da | nu | nu |

### 4.4 Insurance certificate

| Câmp | DB | OCR impl. | OCR date P | OCR date L | Confirm | FE | Compliance | Reporting |
|---|---|---|---|---|---|---|---|---|
| policy_number | JSON | da | 86 | 92 | 63 confirmed | da | nu pe număr | nu în weekly |
| certificate_number | JSON | catalog da | 0 | 0 | 0 | da | nu | nu |
| insurance_provider | JSON | da | 94 | 95 | 66 | da | nu | nu |
| insurer / underwriter / broker | JSON; catalog `3df063e` | L da | 0 | 95 / 62 / 67 | 0 | local da; Render `63fa485` nu | nu | nu |
| policyholder | JSON | da | 0 | 98 | 0 | da | nu | nu |
| covered_driver_names | JSON | da | 96 | 98 | 65 | review | nu | nu |
| covered_vehicle_registrations | JSON | da | 96 | 96 | 66 | da | nu | nu |
| permitted_use | JSON | L | 0 | 96 | 0 | local | nu | nu |
| hire_and_reward | JSON | da | 97 | 89 | 66 | da | nu ca regulă închisă | nu |
| restrictions / exclusions | JSON | L | 0 | 96 / 3 | 0 | local | nu | nu |
| policy_start_date | JSON | da | 68 | 82 | 49 | review | nu | nu |
| expiry_date | coloană + JSON | da | 90 | 88 | 71 | da | da | expiry docs |

### 4.5 MOT certificate

| Câmp | DB | OCR impl. | OCR P | OCR L | Confirm | FE | Compliance | Reporting |
|---|---|---|---|---|---|---|---|---|
| vehicle_registration | JSON | da | 95 | 85 | 22 | da | nu | nu |
| mot_test_number | JSON; catalog `3df063e` | da | 75 | 79 | 10 | local da; `63fa485` nu | ignorat la mismatch | nu |
| test_date | JSON | da | 78 | 79 | 19 | da | MOT due via `admin_best_document_field` | vehicle register |
| expiry_date | coloană + JSON | da | 88 | 83 | 22 | da | da | da |
| test_result | JSON | da | 0 | 83 | 0 | da | nu | nu |
| mileage | JSON | da | 0 | 3 | 0 | da | nu | nu |

V5C confirmat doar pe 6/111. MOT confirmed 22/111. Majoritatea MOT rămân declared/OCR.

### 4.6 V5C logbook

| Câmp | DB | OCR impl. | OCR P | OCR L | Confirm | FE | Compliance | Reporting |
|---|---|---|---|---|---|---|---|---|
| vehicle_registration | JSON | da | 100 | 100 | 6 | da | nu actualizează `vehicles` | nu |
| first_registration_date | JSON | da | 38 | 37 | 4 | da | MOT due | MOT due |
| make / model / colour | JSON | da | 95 / 89 / 91 | similar | 6 | da | nu | nu |
| year_of_manufacture | JSON | da | 0 | 0 | 0 | da | nu; vârsta folosește `vehicles.year` | nu |
| fuel_type | JSON | da | **0** | 77 | 0 | da | EV nu citește V5C | nu |
| keeper_name / address | JSON | da | 72 / 77 | 75 / 78 | 6 | da | nu | nu |

### 4.7 Proof of identity

| Câmp | DB | OCR | Date | Confirm | Backend | FE | Compliance | Reporting |
|---|---|---|---|---|---|---|---|---|
| orice câmp structurat | nu | nu în catalog | nu | nu | nu | **neimplementat**; `keyInformation` așteaptă câmpuri inexistente | doar prezență fișier/status | nu |

### 4.8 Proof of address

La fel: fără catalog, fără OCR producție, fără field sets. UI: preview/status. `keyInformation` cere name/postcode care nu sunt populate.

### 4.9 Bank statement

La fel. UI poate masca un `account_number` dacă ar exista în fields; azi fields = gol. Date bancare din profil sunt alt depozit, neinspectat aici ca flux OCR.

### 4.10 Electronic counterpart

| Câmp | DB field set | OCR producție | Shadow L | FE structurat |
|---|---|---|---|---|
| licence_number, check_code, issue_number, valid_from/to, penalty_points, endorsements, driver_name | nu în catalogul de producție | nu; tipul e sărit de OCR producție | da, 110 documente; CASE-DRV-001 = unknown | neimplementat în Profile; `formatDocumentIdentityLine` arată licence number dacă fields există |

### 4.11 Hire agreement

| Câmp | Producție | Shadow L | FE |
|---|---|---|---|
| rental_company, hirer_name, vehicle_registration, agreement_reference, permitted_use, start/end | fără field sets | 52 documente | doar „Optional · Uploaded” |

### 4.12 Operator licence

Stocare: coloane `drivers` + field set `declared` (137, aproape goale: number 1, authority 4, expiry 1). OCR producție: 0. Confirm: 0. UI: `OperatorLicenceCard` editează coloanele, nu field sets. Compliance payload include operator ca document structurat. Reporting: coloane pe register.

---

## 5. Persistență OCR: ce e unde

### 5.1 Producție, reverificat 28/12/2026

| Obiect | Valoare |
|---|---|
| `document_field_sets` | 1731 |
| declared / ocr_extracted / admin_confirmed / officially_verified | 806 / 663 / 262 / **0** |
| `document_ocr_jobs` | 1574: completed 1384, skipped 109, failed **42**, processing **39** |
| `document_auto_review_jobs` | 73: approved 35, manual 19, skipped 14, failed 4, processing 1 |
| `document_field_audit` | 4352 |
| `dvla_licence_checks` / `licence_verifications` | 0 / 0 |
| OCR `extracted_at` | 25/12/2026 07:08 → 26/12/2026 11:49 |
| `admin_document_extraction_v1` | prezent |
| `admin_mot_operator_due` view | absent; **funcția** `admin_mot_operator_due` este prezentă |
| `driver_job_eligibility` | absent |

OCR producție acoperă doar: driving_licence, pco_licence, phv_licence, insurance, MOT, V5C. Joburile skipped includ aceste tipuri; counterpart/hire/identity/address/bank nu apar în joburile de producție.

663 documente OCR producție ⊂ 831 shadow. 6 documente structurate pending au declared, fără `ocr_extracted`; joburile lor sunt failed/processing. Shadow local le-a extras.

### 5.2 Bază locală

Postgres local: **absent** (`pg_isready` fără răspuns). Nu există un al doilea depozit SQL local de OCR.

### 5.3 Shadow local `.data/ocr-shadow/` (fără rescan)

| Indicator | Reverificat |
|---|---|
| results unice | 831 |
| inventory | 831 |
| extractionStatus | EXTRACTED 421, NEEDS_REVIEW 271, UNKNOWN_TEMPLATE 73, WRONG_DOCUMENT 34, MISSING_PAGE 16, UNREADABLE 16 |
| câmpuri extrase ≥ 2 | 660 (cifra 669 rămâne din auditul anterior; summary-ul nu a fost rescris) |
| adminConfirmed true în shadow | 262, overlap 262/262 cu producție |
| counterpart / hire | 110 / 52 — **doar local** |
| templateVersion | 3b: 664; 3c: 167 |
| decisions.json / corrections.json | goale `[]` |
| summary generatedAt | 2026-12-28T05:01:06.315Z |
| import plan | dry-run, `imported: false` |

Shadow a citit confirmed din producție; nu a scris înapoi.

### 5.4 Ce este doar GitHub / local

- Cod shadow, exception workspace, import planner
- Extracții 3b/3c mai bogate decât `ocr_extracted` din producție
- Câmpuri catalog noi (`mot_test_number`, insurer, fuel_type din extracție locală)
- UI dossier / Fleet Driver Dossier / SharedDocumentTable, dacă Render este încă `63fa485`

### 5.5 Distincții obligatorii

| Strat | Stare |
|---|---|
| Schema migrations | field sets, OCR jobs, audit, extraction view, MOT due: **în producție** |
| OCR code changes | pe GitHub `main`; deploy Render confirmat mai vechi |
| OCR data migration | **neexecutată**; shadow ≠ producție |
| Frontend integration | parțială; Profile review da, listă Documents Centre fără OCR, 5 tipuri fără structură |
| Backend integration | compliance API completă; details API și documents list incomplete |
| Production deployment | ultimul confirmat `63fa485`; live curent UNVERIFIED |

---

## 6. Corecții administrator — comportament actual

Trei căi active:

### Calea A — UnifiedDocumentReview (Profile, Fleet Dossier, Documents Centre review)

1. PATCH `.../document-compliance/fields`
2. `saveDeclaredFields` scrie **declared**
3. patch coloane `licence_number`, `issuing_authority`, `expiry_date` dacă sunt în catalog
4. `confirmDeclaredFields` copiază declared → **admin_confirmed**
5. audit pe câmpurile declared schimbate + eveniment confirmed `*`
6. mismatch: confirmed închide mismatch-ul deschis în view dacă declared = confirmed

Documents Centre review folosește aceeași cale. Lista se reîncarcă din documents API; identity vede confirmed.

### Calea B — EditLicenceDialog / EditExpiryDialog

PATCH `.../documents/{driver\|vehicle}/[id]/licence` sau `/expiry`.

- Actualizează **doar** coloanele documentului
- **Nu** scrie declared / confirmed
- **Nu** creează audit de câmp
- **Nu** recalculează mismatch
- Documents Centre vede coloana, nu neapărat field sets
- Compliance payload poate rămâne pe declared vechi până la un GET care face fillEmptyFields doar pe goluri, **nu** pe valori deja populate
- Rapoartele TfL live citesc coloana de licence number → văd corecția B
- Review-ul structurat poate arăta încă valoarea confirmed veche

Aceasta rupe „correct once, use everywhere”.

### Calea C — OperatorLicenceCard și tab Compliance

- Operator card: PATCH coloane `drivers`, fără field sets
- Compliance tab / `DocumentDetailsPanel`: `saveFields` pe aceeași cale A, dar draft-ul pornește din **declared**, nu din confirmed. Un admin poate reconfirma declared vechi peste o confirmare mai nouă dacă nu observă diferența.

### Recalc OCR / overwrite

- După A, mismatch se recalculează la următoarea citire a view-ului / payload-ului.
- Un OCR ulterior **nu** trebuie să rescrie `admin_confirmed` (cod: `confirmedContradiction` blochează auto-confirm). OCR **poate** actualiza `ocr_extracted`.
- `fillEmptyFields` nu suprascrie declared existent. O corecție B pe coloană **nu** actualizează declared; un OCR ulterior tot nu umple declared dacă declared are deja o valoare veche.
- Înlocuirea fișierului: migrarea spune că o confirmare trebuie ștearsă; de verificat la implementare, neexecutat aici.

### Documents Centre / compliance / rapoarte după corecție

| Acțiune | Documents Centre listă | Profile review | Compliance counters | TfL Reports Centre | tfl-report-fields API |
|---|---|---|---|---|---|
| Calea A, PCO number | identity din confirmed; coloana patch-uită | da | expiry/status, nu numărul | vede coloana | confirmed apoi declared |
| Calea B, PCO number | coloana da | poate rămâne confirmed vechi | neschimbat pe număr | vede coloana | poate rămâne confirmed vechi |
| Calea A, MOT test date | identity MOT nu arată test date | da | MOT due live folosește best field | vehicle register | n/a |
| Calea B, expiry | coloana da | declared/confirmed pot rămâne | contoare pe coloană expiry | da | parțial |

Job eligibility live: `can_receive_jobs` / document status+expiry, nu câmpurile OCR. Driver App: neinspectat în UI; DB eligibility RPC nou absent.

---

## 7. Sursa unică de adevăr — reguli recomandate

Păstrați cele 4 straturi. Nu le fuzionați într-un singur JSON.

### 7.1 Valoarea operațională rezolvată

Pentru fiecare `(document_id, field_key)`:

```
operational =
  officially_verified
  else admin_confirmed
  else declared
  else ocr_extracted          // doar ca propunere afișată, niciodată ca verified
  else coloană legacy, până la migrarea coloanelor
```

Reguli:

1. OCR neverificat **nu** suprascrie `admin_confirmed` sau `officially_verified`.
2. OCR **nu** este tratat tăcut ca verified sau ca official.
3. `declared` este ce a afirmat șoferul sau ce a salvat adminul înainte de confirmare; după confirmare, operational = confirmed.
4. Coloanele `licence_number` / `issuing_authority` / `expiry_date` devin **proiecții** ale valorii operaționale, nu o a doua sursă editabilă.
5. `vehicles.license_plate` / make / model rămân identitatea de catalog; V5C/PHV propun, admin confirmă, sincronizarea e explicită.
6. official rămâne 0 până la o sursă autorizată (DVLA/DVSA/TfL). OCR match ≠ official.

### 7.2 Consumatori, aceeași funcție de rezolvare

- Driver Profile → Documents
- Documents Centre
- Fleet Driver Dossier
- Document Intelligence / tab Compliance
- Admin compliance counters (după ce regula de business o cere)
- Driver App (afișare, nu eligibility inventată)
- Job eligibility
- Expiry automation
- TfL reporting
- Operational reporting

Interzis: copii independente fără sincronizare controlată. Azi există copii: coloane document, field sets, `drivers.operator_licence_*`, `vehicles.*`, profil, shadow local.

### 7.3 API

Un singur resolver backend. Documents list poate întoarce `operational_fields` + `evidence` (cele 4 straturi). Nu mai omite OCR din payload-ul de intelligence; omite-l doar din valoarea operational dacă nu e confirmat.

---

## 8. Plan sigur de integrare viitoare (neexecutat)

Obiectiv: refolosi OCR existent, fără rescan inutil, fără a pierde confirmările.

### Pas 0 — îngheț

Păstrați shadow, confirmed 262, audit. Nu rulați bulk OCR. Nu importați peste confirmed.

### Pas 1 — afișare, fără date noi

După aprobare:

1. Confirmați commit-ul Render live.
2. Faceți Profile + Documents Centre + Compliance + rapoarte să citească același resolver.
3. În review, arătați extracted ca propunere.
4. Opriți căile B/C de a scrie doar coloane; orice edit trece prin declared+confirmed+audit+proiecție coloane.
5. Deploy UI `3df063e` dacă live este încă `63fa485`.

Efect imediat: câmpurile deja declared/confirmed devin vizibile unitar. OCR producție deja copiat în declared rămâne vizibil. OCR doar în `ocr_extracted` apare ca propunere.

### Pas 2 — dry-run shadow vs producție

Pentru fiecare din cele 831:

- potriviți `documentId` + fingerprint fișier
- comparați shadow `extractedFields` cu `ocr_extracted` producție
- nu atingeți rândurile unde confirmed există și diferă
- listați: producție goală / shadow plin; producție plin / shadow diferit

Cazuri deja cunoscute: 162 documente doar locale (110 counterpart + 52 hire); 6 structurate pending fără OCR producție; CASE-DRV-001 DL/PCO/MOT/insurance/V5C unde shadow e mai bogat.

### Pas 3 — import controlat în `ocr_extracted` numai

Scrieți doar stratul OCR, cu provenance: engine, templateVersion, imported_from=shadow, imported_at. Nu scrieți declared/confirmed. Nu auto-confirmați. Nu porniți OCR.

### Pas 4 — declared gol

Doar unde declared e gol și nu există confirmed: admin poate accepta propunerea OCR. Nu backfill tăcut.

### Pas 5 — tipuri noi

Catalog + extracție pentru identity, address, bank, counterpart, hire, după decizie de business. Counterpart/hire au deja extracție shadow.

### Pas 6 — proiecții și reporting

Register TfL: licence number din operational, nu din coloană divergentă. MOT due deja folosește best field. Eligibility rămâne pe status/expiry până la regula de business.

### Pas 7 — OCR nou

Doar documente noi, failed reale după retry, sau fingerprint schimbat. Joburile processing 39 / failed 42: recovery, nu rescan flotă.

Nu executați pașii 1–7 în această fază.

---

## 9. Calea cea mai scurtă ca administratorul să vadă documentele

Întrebare: ce OCR e vizibil acum, ce lipsește.

**Vizibil azi, dacă se deschide review-ul pe un Admin care servește compliance API:**

- Câmpurile catalog pentru DL, PCO, PHV, insurance, MOT, V5C, operator
- Valoarea din confirmed, altfel declared, altfel OCR
- Alternativa OCR când diferă

**Vizibil în tabel, fără a deschide documentul:**

- Local `3df063e`: key information din confirmed/declared/coloane
- Render `63fa485`: identity line mai scurtă, tot fără OCR brut
- OCR neverificat nu umple tabelul

**Invizibil / incomplet:**

- OCR shadow 3b/3c neimportat
- Counterpart și hire structurat
- Identity, address, bank
- Câmpuri catalog goale în producție dar pline în shadow
- Documents Centre listă fără OCR
- Tab exceptions shadow indisponibil în production

**Calea cea mai scurtă după aprobare, fără rescan:**

1. Verificați deploy-ul Render.
2. Unificați citirea pe compliance payload / resolver (Profile, Centre, Dossier, Compliance).
3. Afișați proposed OCR în tabel ca „neconfirmat”, nu ca adevăr.
4. Importați shadow doar în `ocr_extracted`, dry-run întâi.
5. Abia apoi catalog pentru tipurile fără structură.

Nu e nevoie de rescan pentru cele 663 OCR de producție, nici pentru cele 831 shadow, dacă fingerprint-ul fișierului coincide.

---

## 10. Cele 12 răspunsuri

1. **OCR conectat complet la Driver Profile → Documents?**  
   Nu. Conectat parțial prin compliance API și review. Tabelul, details API și cinci tipuri de document nu consumă OCR unitar.

2. **Câmpuri existente în DB, neafișate?**  
   Da. În review se afișează catalogul, dar tabelul arată doar key information. Câmpuri declared/confirmed precum DOB, forenames, address, MOT test number, V5C keeper, insurance H&R există în field sets și lipsesc din linia de tabel. Documents Centre listă omite OCR. Unele câmpuri catalog (`fuel_type`, `test_result`, capacity) există ca schemă JSON dar sunt goale în producție.

3. **Câmpuri frontend niciodată implementate?**  
   Structură completă lipsă pentru proof of identity, proof of address, bank statement, electronic counterpart, hire agreement. `keyInformation` are ramuri identity/address/bank fără backend care să umple fields.

4. **API care omit OCR existent?**  
   `GET /api/admin/documents` (confirmat: doar declared + admin_confirmed). `GET /api/admin/drivers/[id]`. API-urile de licence/expiry. Operator licence PATCH. Reports Centre live. Compliance API **nu** omite OCR.

5. **Rezultate OCR rămase locale?**  
   Shadow 831, inclusiv 110 counterpart + 52 hire, extracții 3b/3c mai bogate, 6 structurate pending fără OCR producție, decisions/corrections goale. Import inactiv.

6. **OCR deja în producție?**  
   663 `ocr_extracted`, 1384 joburi completed, 806 declared, 262 confirmed, 0 official. extracted_at 25–26/12/2026. Nu include îmbunătățirile shadow din 27–28/12.

7. **Corecțiile admin partajate consistent?**  
   Nu. Calea review confirmă field sets + coloane. Dialogurile licence/expiry scriu doar coloane. Operator card scrie doar `drivers`. Tab Compliance pornește din declared.

8. **Surse duplicate sau conflictuale?**  
   Da: coloane document, 4 straturi, vehicles, operator columns, profil, shadow, OCR jobs. Rapoartele citesc coloane pentru licence number și confirmed pentru issue_date. `admin_best_document_field` e altă rezolvare, folosită la MOT.

9. **OCR existent reutilizabil fără rescan?**  
   Da, cu dry-run și fingerprint. Producție 663 + shadow 831. Nu importați confirmed din shadow; confirmed e deja în producție (overlap 262).

10. **Migrări și integrări necesare ulterior?**  
    Resolver unic; documents API cu operational+evidence; oprirea scrierilor doar-coloană; proiecții; import shadow → `ocr_extracted`; catalog tipuri noi; recovery joburi stuck; aliniere TfL; fără bulk rescan.

11. **Arhitectura SSOT recomandată?**  
    Păstrați 4 straturi. Operational = official > confirmed > declared > OCR proposal. Coloanele sunt proiecții. Toți consumatorii citesc resolverul. OCR nu verifică și nu suprascrie confirmed/official.

12. **Ce a arătat cazul real?**  
    CASE-DRV-001 are fișiere approved pentru 11 tipuri. OCR producție e mai sărac decât shadow și decât confirmed. Insurance și V5C sunt neconfirmate. Identity/address/bank/hire/counterpart nu au field sets. Tabelul poate arăta confirmed; OCR local mai bun nu e în producție. Corecția PCO din Profile nu e garantată în toate suprafețele dacă se folosește dialogul vechi.

---

## 11. Confirmări de fază

- Producția nu a fost modificată.
- OCR nu a fost rescanat.
- Confirmările, shadow, `decisions.json` și `corrections.json` au fost doar citite.
- Website / Customer App / pricing / booking: neinspectate.
- Fișierele `00`–`20` nu au fost modificate de această investigație.
- Singurul fișier scris: `21-ocr-data-integration-and-single-source-of-truth.md`.
