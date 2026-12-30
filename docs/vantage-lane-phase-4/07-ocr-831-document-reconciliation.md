# Faza 4 — reconciliere OCR a celor 831 de documente

**Dată:** 30/12/2026  
**Producție:** VL NEW `ruskhucrvjvuuzwlboqn`  
**Faza 5:** neîncepută  
**OCR finalizat:** nu. Reconcilierea celor 831 are rezultat de producție pentru fiecare document, dar Faza 4 rămâne neacceptată.  
**Push / deploy / Docker / Driver App / website:** neexecutate  
**Joburi OCR:** ignorate la cererea product owner; nu sunt poartă de reconciliere.

Acest raport nu conține PII. Backup-ul de dinaintea scrierilor a fost capturat în afara Git. Confirmările istorice `admin_confirmed` au fost păstrate și **nu** au fost folosite ca ground truth.

## Universul celor 831

Toate cele 831 de documente shadow există live, cu același tip și același fișier.

| Clasă | Documente |
|---|---:|
| Principale: PCO, DL, V5C, insurance, MOT, PHV | 669 |
| Electronic counterpart | 110 |
| Hire agreement | 52 |
| **Total** | **831** |

Status live în univers: 793 approved, 38 pending. Aprobarea nu a exclus documentul din reconciliere.

## Înainte de scrieri, 30/12/2026

| Indicator | Valoare |
|---|---:|
| drivers | 140 |
| vehicles / live undeleted | 120 / 114 |
| document_field_sets | 1829 |
| declared | 806 |
| ocr_extracted | 760 |
| admin_confirmed | 263 |
| officially_verified | 0 |
| 831 cu rând OCR producție | 760 |
| 831 fără rând OCR | 71 = 58 counterpart + 13 hire |
| Principale cu OCR | 669/669 |
| Counterpart cu OCR | 52/110 |
| Hire cu OCR | 39/52 |

Cifrele product owner au fost confirmate.

## Unde erau rezultatele complete

- Local: `.data/ocr-shadow/results.jsonl` — 831 rezultate, 694 cu câmpuri, 137 goale.
- Local: `.data/ocr-shadow/inventory.json`, `summary.json`, `empty-ocr-classification.json`.
- Producție înainte: 760 rânduri `document_field_sets.ocr_extracted`. 664 dintre ele aveau OCR de producție mai vechi; importul anterior adăugase 383 propuneri safe/protected.
- Din cele 448 neimportate anterior, 377 aveau deja un rând OCR de producție. 71 existau **doar local**.

## Ce s-a scris

S-a folosit infrastructura existentă `document_field_sets` + `document_field_audit`. S-a scris **doar** stratul `ocr_extracted`.

- 760 rânduri actualizate, 71 inserate
- 831/831 au rând OCR de producție
- 718 au cel puțin un câmp propus
- 113 au rând gol cu motiv explicit `_unsupported_reason`
- 698 au excepții stocate în `_exceptions`
- 263/263 confirmări istorice incluse și marcate `historical_admin_confirmed`
- 333 documente cu contradicție reală redeschise; 376 au excepție de contradicție sau mismatch critic după stocare

Nu s-au rescris `admin_confirmed`, `declared`, statusul documentelor sau statusul șoferilor. Niciun șofer nu a fost dezactivat.

## Confirmări istorice

Schema nu distinge confirmarea istorică de noul workflow: există doar `admin_confirmed`, `confirmed_at`, `confirmed_by`. Toate cele 263 au `confirmed_at` între 23/12/2026 și 28/12/2026. Gap înregistrat. Rândurile au rămas neschimbate. Hash-ul confirmărilor este identic înainte/după.

Acuratețea OCR **nu** a fost calculată folosind confirmările istorice ca adevăr.

## Identity, Address, Bank Statement

Înainte: 113 / 111 / 111 documente cu fișier, 0 rânduri OCR, 0 câmpuri utile.  
Extracție țintită executată local cu RapidOCR, fără rescanarea celor 831.

| Tip | Fișiere | Rânduri OCR | Câmpuri utile | Goale cu motiv |
|---|---:|---:|---:|---:|
| proof_of_identity | 113 | 113 | 5 | 108 |
| proof_of_address | 111 | 111 | 64 | 47 |
| bank_statement | 111 | 111 | 73 | 38 |

Identity rămâne slab extras. Rezultatele sunt propuneri și excepții, nu valori operaționale.

## După scrieri

| Indicator | Valoare |
|---|---:|
| document_field_sets | 2235 |
| declared | 806 |
| ocr_extracted | 1166 = 831 univers + 335 identity/address/bank |
| admin_confirmed | 263 |
| officially_verified | 0 |
| șoferi approved / draft / pending_approval / inactive | 100 / 28 / 7 / 5 |

## Admin și automatizare

- Documents Centre și compliance citesc OCR din Supabase.
- Documents → Exceptions citește acum din Supabase, nu din `.data/ocr-shadow`. Shadow API rămâne local și 404 în `NODE_ENV=production`.
- Upload/replacement local pornesc OCR pentru tipurile structurate, inclusiv identity/address/bank, counterpart și hire.
- OCR nu mai completează declared și nu mai auto-confirmă. Auto-review nu mai aprobă automat.
- Admin producție **nu** este deployat. Comportamentul live rămâne cel vechi până la deploy.

## Ce lipsește înainte de Faza 5

- Review uman al excepțiilor, inclusiv contradicțiile de pe documente approved/confirmate istoric.
- Parser identity încă insuficient; 108/113 identity fără câmpuri utile.
- Schema nu etichetează separat confirmarea din noul workflow.
- Admin/Driver App nedeployate; automatizarea nouă nu rulează live.
- NINo rămâne 0, neinventat.
- HEIC nativ, build-uri, device, securitate amânată.
- Faza 4 neacceptată. Faza 5 neîncepută.
