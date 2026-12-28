# 20 — Master Business Rules

**Specificație autoritativă operațională Vantage Lane.**  
**Data:** 28/12/2026. Specificație autoritativă. Faza 1 este implementată local și așteaptă review.  
Reconciliere Admin + Supabase + Driver App + OCR + automatizări + notificări. Componentele customer-facing rămân excluse.

## 1. Cum se citește

| Fișier | Rol |
|---|---|
| `00-executive-summary.md` | verdict, medii, baseline reverificat |
| `01-confirmed-business-rules.md` | 37 decizii închise |
| `02-current-system-rules-inventory.md` | 128 reguli, câmpuri complete |
| `03-cross-component-conflicts.md` | conflicte C01–C28 |
| `04` … `15` | domenii |
| `16-business-decisions-required.md` | 20 decizii APPROVED |
| `22-implementation-tracking.md` | tracking faze |
| `23-phase-1-rollout.md` | rollout Faza 1, neaplicat |
| `17-target-operational-architecture.md` | unde se enforce |
| `18-scenario-specification.md` | scenarii 1–50 |
| `19-implementation-dependency-map.md` | faze, rollover 2027, blockere |

O regulă confirmată poate fi neimplementată. Implementarea existentă nu este presupusă corectă.

## 2. Index reguli

- Confirmate: VL-BR-001 … VL-BR-037
- Profil: 038 … 050
- Vehicul / catalog / vârstă / EV: 051 … 069
- Documente: 070 … 091
- OCR / official: 092 … 099
- Status / activare / contoare: 100 … 110
- Eligibilitate / dispatch: 111 … 122
- Expirare / notificări / viitor / autoritate operare: 123 … 128

Total: **128**.

Clasificare principală: CONSISTENT 47, CONFLICTING 50, MISSING 23, DECISION REQUIRED 4, UNVERIFIED 4.

## 3. Confirmate vs implementare

Confirmate și deja consistente ca efect actual: fără T-7; reminder ≠ restricție; ani 2023–2026; EQS Executive; EQS ≠ S-Class pe categorie; Luxury general; identitate exactă; catalog 19; keeper ≠ fail; V5C ≠ ownership; OCR ≠ official; fără anulare automată; păstrare OCR; securitate amânată ca fază; customer-facing exclus.

Confirmate dar conflictuale sau lipsă: reminder 7 zile; restricție după termen pe acceptare; restaurare autoritativă; compliance pe vehicul; V5C pagini; formate V5C; ghiduri; PCO specimen; 4 ani 2027; 7 Series↔i7; EV verificat; contor currently compliant; rezervare pe durata serviciului; culori Grey/Gray UI.

## 4. Surse de adevăr țintă

| Decizie | Sursă de adevăr |
|---|---|
| Identitate | auth + `drivers` |
| Profil | `drivers` + profil extins + bank, collect-once |
| Vehicul | `vehicles.model_id` exact |
| Catalog / categorie / culori / ani | DB catalog versionat |
| Compatibilitate | tabel separat |
| Documente required | `required_documents` + standards |
| Document curent | selecție autoritativă |
| Verificare | 4 straturi |
| Autoritate | listă controlată, șofer și vehicul |
| Expirare | termen efectiv Europe/London |
| Compliance | șofer și vehicul separat |
| Eligibility | o funcție cu motive |
| Availability | online/available, distinct |
| Notificări | automatizarea existentă |
| Rapoarte | aceleași definiții ca eligibility |

Azi există surse multiple: view compliance, oferte, acceptare, `driver_app_vehicle`, fallback Admin, App local.

## 5. Stare producție reverificată

139 șoferi, 114 vehicule, 100 approved/active, 80 eligible, 20 approved/active neeligibili după view. DOB 8/139. Confirmări 262. Official 0. Eligibility RPC absent. 27 automatizări oprite. Reminder 30/15/1 fără 7. Catalog/culori/ani confirmați. OCR jobs failed/processing au crescut față de dimineață: 42/39 față de 38/25.

GitHub `main` = local `3df063e`. Render confirmat anterior `63fa485`. Deploy live UNVERIFIED.

## 6. MOT TfL

Manual V20 (martie 2026) verificat: două MOT dacă > 12 luni de la fabricație; primul MOT ≤ 14 zile înainte de inspecție; al doilea la 6 luni de la grant. Implementarea locală/live operator-due folosește test+6. Greșit față de grant.

Hertsmere și Castle Point: PDF-uri redescarcate, text nerecitit lizibil în acest pas — UNVERIFIED aici.

## 7. Decizii

VL-DEC-001 … VL-DEC-020 sunt **APPROVED**. Textele finale sunt în `16`. Recomandările anterioare care diferă au fost înlocuite.

## 8. Arhitectură și ordine

Vezi `17` și `19`. Urgent separat: rollover vârstă înainte de 01/01/2027. Eligibility unică după autoritate/MOT/contoare. Upload/V5C/profil după decizii. Expirare și future bookings după eligibility. Official după exceptions. Rapoarte la final. Securitatea rămâne blocker de producție, remediere amânată.

## 9. Ce nu s-a făcut

Faza 1 este implementată local. Nicio scriere producție. Niciun push/deploy. OCR neresetat. Confirmări păstrate. Componente excluse neinspectate. Fără imagini specimen. Fără notificări trimise. Faza 2 așteaptă aprobare.
