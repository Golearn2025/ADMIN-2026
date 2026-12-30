# Faza 4 — raport final de acceptanță

**Dată:** 30/12/2026  
**Status Faza 4:** IN PROGRESS — **neacceptată**  
**Faza 5:** neîncepută  
**Producție:** VL NEW `ruskhucrvjvuuzwlboqn` — migrări, import OCR `ocr_extracted` și completări de coloane goale executate după autorizare  
**Push / deploy / App Store / Play / notificări / activări / restricții:** neexecutate  
**Commit local al acestui raport:** după actualizare, fără push

Acest raport nu conține PII. Backup-ul de dinaintea scrierilor stă în afara Git. Profilul vizat este cel din **Driver App**; Admin doar îl afișează și îl corectează autorizat.

## Reconciliere producție

### Înainte de scrieri, 30/12/2026

| Indicator | Valoare live |
|---|---:|
| drivers | 140 |
| vehicles | 120 |
| driver_documents | 670 |
| vehicle_documents | 743 |
| document_field_sets | 1733 |
| declared | 806 |
| ocr_extracted | 664 |
| admin_confirmed | 263 |
| officially_verified | 0 |
| document_ocr_jobs | 1608 |
| processing / completed / failed / skipped / queued | 72 / 1385 / 42 / 109 / 0 |
| auto-review jobs | 73 |
| `drivers.middle_name` | absent |
| `vehicles.first_registration_date` | absent |
| `compliance_driver_register` rânduri | 0 |
| NINo completate | 0 |

### După scrieri, 30/12/2026

| Indicator | Valoare live |
|---|---:|
| drivers | 140 |
| vehicles | 120 |
| driver_documents | 670 |
| vehicle_documents | 743 |
| document_field_sets | 1829 |
| declared | 806 |
| ocr_extracted | 760 |
| ocr_extracted nonempty | 711 |
| admin_confirmed | 263 |
| officially_verified | 0 |
| document_ocr_jobs | 1608 |
| processing | 72 |
| auto-review jobs | 73 |
| `drivers.middle_name` | prezent; 20 completate, 120 încă goale |
| `compliance_driver_register` rânduri | 106 |
| NINo completate | 0 |
| status șoferi approved / draft / pending_approval / inactive | 100 / 28 / 7 / 5 |

Confirmările admin 263 și official 0 sunt neschimbate. Niciun șofer nu a fost activat, suspendat sau șters.

## Bază legală National Insurance Number

- SI 2000/3146 reg. 13(2)(b): operatorul PHV Londra trebuie să țină **national insurance number** al fiecărui șofer disponibil.
- SI 2000/3146 reg. 16(1)(b): păstrare **12 luni** de la data la care șoferul a încetat să mai fie disponibil.
- TfL PHV Operator Handbook și PHV102 repetă aceeași obligație.
- NINo **nu** este Policy Number, Driving Licence Number, PCO Number, UTR sau Right to Work share code.
- Validarea de format **nu** dovedește deținerea și **nu** este verificare oficială.
- Nu s-a creat o a 10-a categorie de document.
- Nu s-au inventat valori NINo. Registrul nou creat are status `missing` și NINo gol.

Câmp canonic: `compliance_driver_register.national_insurance_number`.

## Migrări aplicate în producție, 30/12/2026

Cale: Supabase Management API pe proiectul VL NEW, apoi verificare de schemă. Istoric înregistrat în `supabase_migrations.schema_migrations`.

| Versiune | Rezultat | Verificare |
|---|---|---|
| `20261228120000_vehicle_age_policy_v1` | aplicată | `first_registration_date` prezent; azi 2023–2026; la 01/01/2027 2023–2027; 0 vehicule live în afara intervalului |
| `20261228180000_document_field_resolver_v1` | aplicată | `admin_best_document_field` = official curent, apoi admin_confirmed, apoi declared; OCR nu mai este valoare operațională |
| `20261229120000_phase4_photo_slots_and_profile_v1` | aplicată | `drivers.middle_name`, `driver_profile_extended.middle_names`; sloturi Side/Interior opționale pe 9 organizații |
| `20261229133000_phase4_driver_declared_and_ocr_rls_v1` | aplicată | policy SELECT propriu + INSERT/UPDATE doar `declared` |
| `20261229150000_phase4_national_insurance_v1` | aplicată | coloane status/review, audit mascat, RPC `driver_get_own_national_insurance` și `driver_declare_national_insurance` |

## Import OCR

Importul a scris **doar** stratul `ocr_extracted`. Clasele live reconfirmate înainte de scriere: safe 274, protected_confirmation 109. Acestea coincid cu dry-run-ul. Review și unsupported au rămas neimportate.

| Clasă | Dry-run 29/12 | Live 30/12 | Acțiune |
|---|---:|---:|---|
| safe | 274 | 274 | import `ocr_extracted` |
| protected_confirmation | 109 | 109 | import `ocr_extracted`; confirmarea admin neatinsă |
| review | 359 | 311 | neimportat |
| unsupported | 89 | 137 | neimportat |
| **Importate** | | **383** | 664 → 760 rânduri OCR |

Diferența review/unsupported față de dry-run păstrează același rest de 448 documente; doar împărțirea internă diferă. Nu s-au importat ca bloc cele 694.

## Coloane goale completate

Ordine: `admin_confirmed`, apoi `declared`, apoi `ocr_extracted`. Valorile deja completate nu au fost suprascrise. Prenumele și numele existente au rămas neschimbate.

| Țintă | Înainte | După | Completate acum |
|---|---:|---:|---:|
| `drivers.middle_name` gol | 140 | 120 | 20 |
| `driver_profile_extended` rânduri | 15 | 107 | 92 inserate, 8 actualizate |
| extended DOB completat | 8 din 15 | 101 | |
| `compliance_driver_register` rânduri | 0 | 106 | 106; DOB 100, adresă 105, postcod 72, NINo 0 |
| vehicule live make gol | 111 | 15 | 99 vehicule actualizate |
| vehicule live model completat | | 91 | |
| `vehicles.first_registration_date` | 0 | 42 | 42 |
| `driver_documents.licence_number` gol | 513 | 484 | 29 |
| `vehicle_documents.licence_number` gol | 642 | 552 | 90 |

`vehicles.year` nu a fost rescris din OCR. Joburile OCR blocate nu au fost necesare pentru această completare și au rămas 72 `processing`.

## Vechime vehicul pentru 01/01/2027

Migrarea este live. La 30/12/2026 intervalul acceptat este **2023–2026**. De la 01/01/2027 intervalul calculat este **2023–2027**. Flota live actuală este în 2023–2026. Versiunile Driver App instalate rămân neverificate pe device.

## Rezultate pe cerințe

| # | Cerință | Rezultat | Dovezi |
|---|---|---|---|
| 1 | Checkpoint Admin | BLOCKED | HEAD `1d895bf`; working tree Faza 4 încă necomis integral |
| 2 | Checkpoint Driver App | BLOCKED | HEAD `51b4115`; diff Faza 1+4 necomis |
| 3 | Fișiere schimbate | PASS | vezi secțiunea fișiere |
| 4 | Migrări pregătite | PASS | aplicate în producție și verificate |
| 5 | Mediu izolat | OPRIT | stack local oprit la cerere; nu mai este poarta curentă |
| 6 | Ciclu OCR automat | PARȚIAL | import shadow executat; 72 joburi processing rămase |
| 7 | Acoperire și acuratețe OCR | FAIL | 99% nesustinut |
| 8 | National Insurance Number | PASS schemă / EMPTY date | RPC live; 0 NINo; nu s-au fabricat valori |
| 9 | Profil personal din documente | PARȚIAL | coloane goale completate unde maparea există |
| 10 | Informații bancare | PASS local | fără ecran Banking nou |
| 11 | Informații asigurare | PARȚIAL | coloane document goale completate unde maparea există |
| 12 | Upload documente | PASS local | UX local; E2E device neverificat |
| 13 | HEIC/HEIF | FAIL | conversie nativă neverificată; upload HEIC rămâne respins |
| 14 | V5C multi-pagină | PARȚIAL | first registration completat pe 42 vehicule |
| 15 | Mapare fotografii | PASS schemă | sloturi Side/Interior opționale în producție |
| 16 | Screenshot-uri sanitizate | PARȚIAL | dovezi izolate anterioare; nu sunt poarta de acceptanță producție |
| 17 | Build-uri native | BLOCKED | iOS/Android neverificate |
| 18 | Compatibilitate Driver App existent | DEFERRED | versiunile instalate neverificate pe device |
| 19 | Reconciliere producție | PASS | recount înainte/după |
| 20 | Import OCR | PASS reconciliere 831 | toate cele 831 au rezultat de producție în `ocr_extracted`; OCR nu este declarat finalizat |
| 21 | Joburi OCR | IGNORATE | product owner: joburile au fost teste; nu sunt poartă de reconciliere |
| 22 | Blockere release producție | PASS înregistrate | securitate amânată, nerezolvată |
| 23 | Review pre-release Driver App | DEFERRED | inventar separat, neimplementat |

## Ce rămâne înainte de acceptarea Fazei 4

- 120 `middle_name` încă goale; 33 șoferi fără rând extended; NINo 0 — trebuie colectat de la șofer, nu inventat.
- Reconcilierea 831 este în `07-ocr-831-document-reconciliation.md`. Review uman al excepțiilor rămâne necesar.
- Confirmările istorice 263 sunt păstrate, dar nu sunt ground truth.
- Identity/address/bank au rânduri OCR țintite; identity rămâne slab extras.
- HEIC nativ, build-uri iOS/Android, device fizic.
- Ținta OCR 99% nesustinută.
- Driver App încă poate avea URL de producție hardcodat în unele căi; deploy Admin/Driver App neexecutat.
- Securitate platformă amânată.
- Faza 5 nu începe.

## Concluzie

Faza 4 **nu** îndeplinește poarta de acceptanță. Producția a primit migrările cerute, reconcilierea OCR a celor 831 ca propuneri/excepții și completarea coloanelor goale. Confirmările istorice sunt păstrate și nu sunt tratate ca adevăr absolut. OCR nu este declarat finalizat. Faza 5 nu a început. Nu s-a făcut push sau deploy.
