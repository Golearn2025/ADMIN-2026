# 17 — Arhitectură operațională țintă

Neimplementat. Reutilizează obiectele existente. Țintă: adminii revizuiesc excepții reale.

## Unde se enforce

| Regulă | Loc principal | Consumatori |
|---|---|---|
| Identitate șofer | Auth `auth.uid()` + `drivers` | App, acceptare, Admin |
| Profil | `drivers` + `driver_profile_extended` + bank | App collect-once, Admin, rapoarte |
| Identitate vehicul | `vehicles` + model_id exact | App, Admin, OCR compare |
| Catalog | DB `vehicle_models` / categories / colors | App, Admin; customer-facing coordonat cu Cristi |
| Categorie | derivată din model, CHECK | DB |
| Compatibilitate | tabel separat de identitate | oferte, acceptare, dispatch |
| Cerințe document | `required_documents` + standards versionate | App, Admin, OCR, compliance |
| Document curent | selecție autoritativă pe tip+entitate | contoare, expirare |
| Verificare | 4 straturi; official separat | Admin exceptions |
| Autoritate | listă controlată, șofer și vehicul | MOT, eligibility, rapoarte |
| Expirare operațională | termen efectiv Europe/London | reminder, restricție |
| Compliance șofer / vehicul | funcții separate | contoare, eligibility |
| Job eligibility | o funcție cu motive | oferte, accept, dispatch, dashboard, booking viitor |
| Availability | online/available | hartă, curse imediate; nu înlocuiește compliance |
| Notificări | automation + enqueue + backend existent | reminder, expiry, booking |
| Reporting | aceleași definiții ca eligibility | Reports Centre |

## Principii

- DB constraints/functions pentru invariante: an, model/categorie, document curent, eligibility.
- Config versionată pentru standarde, obligativitate, zile reminder, autorități.
- Backend Admin pentru review, dispatch, rapoarte.
- Driver App UI pentru colectare, upload, motive de blocare.
- OCR propune; nu official; nu rescrie confirmed.
- Automation existentă pentru reminder și expiry; fără sistem paralel.
- Securitate: documentată ca blocker, remediere amânată, nu uitată.

## Eligibility țintă

Input: driver, vehicle, leg, as_of.  
Output: ok, blocking, reasons[].  
Vehicle-level: un vehicul neconform nu oprește altul.  
Booking: as_of = service_end pentru VL-BR-036.  
Compatibilitate: 7 Series ↔ i7; fără EQS pe S-Class.

Migrarea locală actuală este un pas, nu ținta finală: încă combină compliance pe șofer și cere model exact.

## Ce nu se rescrie

Catalogul confirmat. OCR shadow și 262 confirmări. Reports Centre. Dispatch waves. Inbox/OneSignal/email existente. Contractele de booking.
