# 11 — Contoare de compliance

VL-BR-020: contorul reprezintă documentele **actualmente conforme**, nu doar aprobarea istorică.

## Azi

`driver_compliance_v3` pentru VL, un vehicul: numitor 9 (5+4).

- required = driver required + vehicle required × număr vehicule
- approved = tipuri distincte aprobate
- expired = rânduri required cu `expiry_date < now()`, fără a cere approved și fără document curent
- ok doar dacă approved = required și expired = 0
- poze, counterpart, hire excluse din numitorul VL

Admin:

- Overview: 5+4, poze opționale
- Alte ecrane pot include poziții extra
- Listă Ready = `can_receive_jobs`

Live: 80 cu `can_receive_jobs`. 0 `replaces_document_id`.

## Țintă

Pentru un vehicul fără scutire: 9/9 currently compliant.  
Cu scutire MOT legitimă: 8/8, numitor condiționat. VL-BR-107.

Indicatori separați:

- required / approved / compliant / missing / expired / pending / exempt
- official verification
- documente istorice înlocuite
- mai multe vehicule, fiecare cu propriul contor
- poze și onboarding ca indicatori separați, nu amestecați în 9/9 până la decizie

Admin și Driver App același calcul. VL-BR-110.

Aprobarea istorică rămâne vizibilă separat de contorul curent.

Nu include pozele în 9/9 fără VL-DEC-005. Nu include counterpart fără VL-DEC-007.
