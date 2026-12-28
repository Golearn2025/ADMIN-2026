# 10 — Activare șofer și vehicul

Separă: cont, onboarding, aprobare istorică, compliance curent, disponibilitate, eligibilitate job.

## Flag-uri live

| Flag | Rol observat |
|---|---|
| `status` | draft, pending_approval, approved, inactive |
| `is_approved` | aprobare cont |
| `is_active` | cont activ |
| `is_available` | disponibilitate; go online |
| `online_status` | online/offline; 22 online |
| `onboarding_status` | 98 approved încă `review` |
| `deleted_at` | soft delete |
| `compliance_status` | ok / missing / expired / no_vehicle |
| `can_receive_jobs` | activ + aprobat + vehicul + required + fără expired required |

139 nedeletați. 100 approved+active. 5 inactive. 0 suspended. 27 draft. 7 pending_approval.

## Activare Admin

- Buton vizibil dacă nu e deja approved/active; blocat dacă compliance ≠ ok.
- API approve cere `compliance_status=ok`, setează approved/active/is_approved. Nu atinge online.
- Nu cere poze, DOB, autoritate, MOT operator-due, official.

## Acces și online

- Home/jobs după approved.
- Go online: `is_active`, `is_approved`, documente expirate locale. Nu cere `can_receive_jobs`.
- Ofertele nu cer online și nu cer compliance.
- Online ≠ compliant. Approved ≠ available.

## Combinații inconsistente observate

- approved + active + compliance expired/missing/no_vehicle: 20
- approved + onboarding review: 98
- approved + profile photo pending: 25
- oferte vizibile fără can_receive_jobs
- acceptare fără approved/compliance

Nu s-au găsit online fără approved.

## Cine decide

| Decizie | Azi | Țintă |
|---|---|---|
| Aprobare istorică cont | Admin | Admin |
| Activare/suspend/deactivate | Admin | Admin; rămâne după restaurare compliance |
| Compliance curent | view la citire | automat, document curent, termen efectiv |
| Eligibilitate job | fragmentat | automat, aceeași funcție |
| Online | șofer, cu verificări locale | șofer; nu înlocuiește compliance |
| Activare vehicul | status vehicul | independent; eșecul oprește doar vehiculul |

## Model propus

Driver-level: documente șofer + cont.  
Vehicle-level: documente, vârstă, MOT operațional, status vehicul.  
Eligibilitate cursă: șofer conform + vehicul conform + compatibilitate + (țintă) interval serviciu.

`driver_compliance_v3` combină toate vehiculele într-o decizie de șofer. Contrazice VL-BR-008.

## Restaurare

Aprobarea istorică rămâne. Compliance eșuat restricționează joburile. După înlocuire conformă, recalcul automat. Suspendarea rămâne. VL-BR-005, VL-BR-006.
