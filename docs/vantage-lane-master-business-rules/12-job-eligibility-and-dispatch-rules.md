# 12 — Eligibilitate curse și dispatch

Păstrează contractele de booking. Nu modifica pricing.

## Implementări live

1. `driver_compliance_v3.can_receive_jobs` — cea mai completă regulă live, incompletă.
2. `driver_job_offers_v2` — auth, vehicul active, model sau categorie, wave, CONFIRMED, plată succeeded. Fără compliance. Fără online.
3. `driver_app_vehicle.can_receive_jobs` — un document auto aprobat.
4. `driver_accept_job(p_leg_id, p_driver_id)` — App; fără compliance; fără vehicul salvat; identitate client dacă `p_driver_id` e trimis.
5. `driver_accept_job(p_driver_id, p_vehicle_id, p_booking_leg_id)` — verifică `driver_app_vehicle`; nu leagă `auth.uid()`.
6. `driver_job_eligibility` — prezent în VL NEW ca funcție aditivă. Nu este folosită de acceptare, oferte sau dispatch cât timp enforcement-ul este oprit.

Ambele acceptări: EXECUTE anon + authenticated.

## Local, nedeployat

Migrarea `20261226180000` leagă acceptarea de `auth.uid()`, respinge substituția, cere eligibility. Totuși eligibility locală încă: compliance combinat pe șofer; model exact; MOT operator-due pe logica test+6. Nu e încă ținta finală VL-BR-008 / VL-BR-015 / TfL grant.

Admin dispatch local folosește `can_receive_jobs` cât timp enforcement-ul este oprit. După autorizare apelează `driver_job_eligibility` și, dacă funcția lipsește, cade pe motorul Admin unificat, nu pe regulile vechi.

Backend notificări Cursor-Projects apelează `driver_job_eligibility`. Live RPC absent. Deploy UNVERIFIED.

## Vehicul ofertă vs acceptare

Oferta alege un vehicul potrivit. Acceptarea App nu salvează `assigned_vehicle_id`. VL-BR-117.

## Faza 6 — 30/12/2026

Admin citește rezultatele motorului central din producție prin `admin_fleet_eligibility_v1()` / `driver_job_eligibility`. Lista Drivers, profilul și Work Queue afișează Account Status, Compliance Status și Job Eligibility calculate. Enforcement-ul este oprit: joburile live rămân pe `driver_compliance_v3.can_receive_jobs`.

Migrarea aditivă `20261230120000` este aplicată în VL NEW. Nu înlocuiește acceptarea, ofertele, start trip sau dispatch. Fișierul `20261230180000_phase6_enforcement_unapplied.sql` rămâne neaplicat până la aprobarea enforcement-ului.

Compatibilitate model: BMW 7 Series ↔ BMW i7. EQS nu substituie S-Class.

## Țintă

O singură funcție autoritativă:

`eligibility(driver, vehicle, leg, as_of) → ok + motive`

Consumatori: activare (informativ), activare vehicul, vizibilitate job, acceptare, dispatch, dashboard compliance, rezervări viitoare.

Motive clare: document lipsă/expirat, MOT operațional, autoritate, vehicul inactiv, model incompatibil, cont suspendat, interval serviciu.

Online nu este același lucru cu eligibility. Politica „trebuie online pentru curse avans” nu se inventează. VL-DEC-014.

## Securitate

Substituția de identitate și EXECUTE anon sunt blockere de producție. Remedierea e amânată prin VL-BR-023, nu anulată. Documentată separat în `19`.

## Reverificare

- `driver_job_eligibility` și `admin_fleet_eligibility_v1` sunt aplicate aditiv în VL NEW. Enforcement-ul rămâne oprit.
- 2 overload-uri accept neschimbate: confirmat
- oferte fără compliance: confirmat
- curse viitoare asignate: 0
- Admin dispatch folosește regula live `can_receive_jobs` cât timp enforcement-ul este oprit
