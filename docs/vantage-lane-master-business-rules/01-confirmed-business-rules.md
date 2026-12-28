# 01 — Reguli de business confirmate

Aceste decizii sunt deja aprobate. Nu sunt întrebări deschise.  
O regulă poate fi **CONFIRMED** ca business și **CONFLICTING** sau **MISSING** ca implementare. Ambele stări sunt înregistrate în `02-current-system-rules-inventory.md`.

Sursa comună: deciziile confirmate din brief-ul Master Business Rules, 28/12/2026, plus auditul `docs/vantage-lane-end-to-end-audit/`.

| ID | Regulă | Status business | Implementare actuală |
|---|---|---|---|
| VL-BR-001 | Nu se introduce restricție generală cu 7 zile înainte de expirare | CONFIRMED | CONSISTENT — restricția de 7 zile nu există live |
| VL-BR-002 | Reminder-ele de expirare sunt 30, 15, 7 și 1 zi înainte | CONFIRMED | MISSING — config live 30/15/1, reguli oprite, fără cron de expirare |
| VL-BR-003 | Restricția începe numai după termenul efectiv de compliance | CONFIRMED | CONFLICTING — view-ul expiră după `expiry_date`; acceptarea live nu citește compliance |
| VL-BR-004 | Reminder-ele nu restricționează șoferul cât documentele sunt încă valide | CONFIRMED | CONSISTENT ca intenție; reminder-ele nu rulează |
| VL-BR-005 | După înlocuire conformă, eligibilitatea se restaurează automat dacă restul condițiilor sunt îndeplinite | CONFIRMED | CONFLICTING — view-ul se recalculează; acceptarea live ignoră view-ul |
| VL-BR-006 | Suspendarea și dezactivarea independente rămân în vigoare după restaurare | CONFIRMED | PARȚIAL — suspend/deactivate setează `is_active=false`; restaurarea de compliance nu le anulează |
| VL-BR-007 | Eșecul de compliance la nivel de șofer afectează șoferul | CONFIRMED | PARȚIAL — view-ul aplică eșecul de șofer; acceptarea nu |
| VL-BR-008 | Eșecul de compliance la nivel de vehicul afectează doar vehiculul respectiv | CONFIRMED | CONFLICTING — `driver_compliance_v3` înmulțește documentele auto cu toate vehiculele |
| VL-BR-009 | V5C cere paginile 2 și 3 | CONFIRMED | CONFLICTING — un singur upload, fără cerință de pagini |
| VL-BR-010 | V5C acceptă un PDF, două poze clare sau o poză cu ambele pagini | CONFIRMED | MISSING — fără multi-foto / multi-pagină în UI |
| VL-BR-011 | Ghidurile vizuale de upload sunt obligatorii ca cerință de produs | CONFIRMED | MISSING — zero imagini exemplu |
| VL-BR-012 | Exemplul PCO trebuie să arate documentul de licență, nu doar badge-ul | CONFIRMED | MISSING — fără ghid vizual |
| VL-BR-013 | Politica de 4 ani calendaristici intră la 01/01/2027 | CONFIRMED | MISSING — neimplementată intenționat până la specificație |
| VL-BR-014 | Până la 31/12/2026 se păstrează anii 2023–2026 | CONFIRMED | CONSISTENT — live 2023–2026 |
| VL-BR-015 | O cursă BMW 7 Series poate primi BMW 7 Series sau BMW i7 compatibil | CONFIRMED | CONFLICTING — ofertele cer model exact dacă `vehicle_model_id` este setat |
| VL-BR-016 | Mercedes EQS rămâne Executive | CONFIRMED | CONSISTENT — catalog live |
| VL-BR-017 | Mercedes EQS nu substituie Mercedes S-Class | CONFIRMED | CONSISTENT pe categorie (EQS Executive, S-Class Luxury); UNVERIFIED pe booking live customer-facing |
| VL-BR-018 | Vehiculele full electric trebuie identificate independent de categoria comercială | CONFIRMED | CONFLICTING — doar `vehicle_models.is_electric`; fără combustibil verificat pe vehicul |
| VL-BR-019 | Nu se lansează categorii electrice noi pentru clienți în această fază | CONFIRMED | CONSISTENT în acest perimetru operațional |
| VL-BR-020 | Contorul de compliance reprezintă documentele actualmente conforme, nu doar aprobarea istorică | CONFIRMED | CONFLICTING — contoare diferite; expirarea numără rânduri, nu documentul curent |
| VL-BR-021 | Munca OCR și confirmările admin existente se păstrează | CONFIRMED | CONSISTENT — 831 shadow, 262 confirmări, neschimbate în această fază |
| VL-BR-022 | Automatizările existente se reutilizează, nu se dublează | CONFIRMED | PARȚIAL — infrastructura există, oprită |
| VL-BR-023 | Remedierea de securitate și RLS este amânată | CONFIRMED | CONSISTENT ca decizie de fază; riscurile rămân blockere |
| VL-BR-024 | Componentele customer-facing rămân în afara acestei faze | CONFIRMED | CONSISTENT — neinspectate aici |
| VL-BR-025 | Catalogul comercial confirmat: Executive, Luxury, Elite, Elite SUV, SUV, MPV, Jet Class, Sprinter, cu modelele din brief | CONFIRMED | CONSISTENT — 19 modele live |
| VL-BR-026 | Culorile acceptate: Black, White, Silver, Grey, Blue, Green, Brown, Champagne, Red | CONFIRMED | CONSISTENT în DB; CONFLICTING etichetă Admin `Gray` vs `grey` |
| VL-BR-027 | Șoferul alege modelul din catalog; categoria se derivă din model | CONFIRMED | CONSISTENT în Driver App; 0 mismatch live model/categorie |
| VL-BR-028 | O cursă Luxury generală poate primi orice vehicul Luxury eligibil | CONFIRMED | CONSISTENT când `vehicle_model_id` este null |
| VL-BR-029 | O cursă Mercedes S-Class cere un S-Class compatibil | CONFIRMED | CONSISTENT dacă booking-ul setează modelul S-Class; dependență de identificatorii de booking, coordonare Cristi |
| VL-BR-030 | Identitatea reală a vehiculului rămâne exactă în baza de date | CONFIRMED | CONSISTENT — `vehicles.model_id` păstrează modelul real |
| VL-BR-031 | Hybrid / plug-in nu se clasifică automat ca full electric | CONFIRMED | PARȚIAL — catalogul marchează doar modelele full electric așteptate; nu există verificare V5C |
| VL-BR-032 | Keeper V5C diferit de șofer nu este automat eșec de compliance | CONFIRMED | CONSISTENT — nu există blocare automată |
| VL-BR-033 | V5C nu este dovadă de proprietate | CONFIRMED | CONSISTENT ca regulă de review; hire rămâne opțional |
| VL-BR-034 | OCR match nu este verificare oficială | CONFIRMED | CONSISTENT ca separare de straturi; `officially_verified=0` |
| VL-BR-035 | Alertele existente phone/SMS/WhatsApp pentru booking nou se păstrează | CONFIRMED | PARȚIAL / UNVERIFIED live; nu s-au modificat |
| VL-BR-036 | O rezervare viitoare nu se asignează dacă compliance expiră înainte de finalul serviciului | CONFIRMED | MISSING — nicio verificare pe durata serviciului |
| VL-BR-037 | Nu se anulează automat rezervările existente | CONFIRMED | CONSISTENT — nicio anulare automată observată |

## Catalog confirmat (identitate operațională)

- Executive: Mercedes E-Class, BMW 5 Series, BMW i5, Mercedes EQE, Mercedes EQS
- Luxury: Mercedes S-Class, BMW 7 Series, BMW i7
- Elite: Bentley Flying Spur, Mercedes-Maybach S-Class, Rolls-Royce Ghost, Rolls-Royce Phantom
- Elite SUV: Bentley Bentayga, Rolls-Royce Cullinan
- SUV: Range Rover
- MPV: Mercedes V-Class, Mercedes EQV
- Jet Class: Mercedes Jet Class
- Sprinter: Mercedes Sprinter

Modele full electric așteptate: BMW i5, BMW i7, Mercedes EQE, Mercedes EQS, Mercedes EQV.

Nu se mută automat EQS la Luxury. Nu se inventează substituții suplimentare de model. Nu se introduc restricții suplimentare de culoare fără aprobare.

## Politica de vârstă confirmată

- Până la 31/12/2026: ani acceptați 2023–2026.
- De la 01/01/2027: vechime maximă 4 ani calendaristici. 2027 acceptă 2023–2027. 2028 acceptă 2024–2028.

## Ce nu este redeschis

Nu se reîntreabă: restricția de 7 zile; programul 30/15/7/1; restaurarea automată; separarea șofer/vehicul; V5C paginile 2 și 3; ghidurile vizuale; EQS Executive; 7 Series ↔ i7; S-Class fără EQS; EV independent de categorie; păstrarea OCR; reutilizarea automatizărilor; amânarea securității; excluderea componentelor customer-facing.
