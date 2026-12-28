# 15 — Raportare operațională

Nu modifica pricing sau calcule financiare. Nu fabrica date. Nu afișa PII în această specificație.

## Surse Admin locale

Reports Centre: CSV / Excel / PDF. Catalog `lib/compliance/reports/catalog.ts`.

TfL / registre: weekly drivers, weekly vehicles, driver register, vehicle register, booking register, staff/DBS, complaints, lost & found, licence verification, fleet capacity, subcontracted bookings, operator compliance, inspection, weekly history.

Operațional: all/active/inactive/pending/approved/eligible/ineligible/online drivers, missing/expired docs, vehicles, upcoming/completed/cancelled bookings.

Eligible drivers folosesc `can_receive_jobs` din lista Admin, nu aceeași regulă ca acceptarea live. VL-BR-142 echivalent: raportarea ≠ dispatch ≠ acceptare.

## Câmpuri incomplete, fără a inventa valori

- DOB 8/139
- profil extins 15/139
- middle name absent
- authority murdară / missing
- operator licence 1/139
- licence_number pe driving_licence: 78 documente cu număr
- EV după model, nu V5C

Exportul TfL poate fi incomplet. Nu s-au completat date lipsă.

## Reguli de raportare

- Aceleași definiții ca eligibilitatea: registered / approved / active / compliant / eligible / online
- Eligible ≠ online ≠ approved
- EV: registered, approved, compliant, eligible, pe model și categorie
- MOT: arată certificate expiry și termen operațional
- Documente: currently compliant, nu doar istoric approved
- Câmpuri lipsă rămân goale, marcate missing
- Rapoartele financiare rămân pe sursele existente; în afara remedierii de compliance

## Ce lipsește ca pachet

Raport EV dedicat. Rezervări viitoare la risc. Eligibilitate pe vehicul. Official verification (azi zero). Autoritate curată.
