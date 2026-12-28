# 18 — Specificație scenarii 1–50

Metodă: analiză statică + interogări read-only. **Nu** s-au executat teste pe conturi, documente sau rezervări reale.

Coloane: App = acces Driver App; Online; Jobs; Accept; Dispatch; Counter; Notify; Future; Restore.

Legenda așteptat: comportament țintă după regulile confirmate, nu implementarea de azi.

| # | Scenariu | Observat azi | Așteptat | App | Online | Jobs | Accept | Dispatch | Counter | Notify | Future | Restore | Reguli | Dependențe | Teste |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Șofer nou, profil incomplet | onboarding permite review fără DOB/adresă | profil confirmat înainte de review, după DEC-001/003 | da onboarding | nu | nu | nu | nu | incomplet | nu | n/a | n/a | 038–043, 050 | App, profil | onboarding fără DOB nu ajunge Ready |
| 2 | Documente lipsă | compliance missing; app blochează submit parțial | listă lipsuri clare | da | nu | nu | nu | nu | <9 | da documents | n/a | n/a | 070–079, 100 | required_documents | missing blochează activarea |
| 3 | Toate încărcate, pending | nu e activ până la approve | coadă excepții | da | nu | nu | nu | nu | pending | da | n/a | n/a | 100 | Admin review | pending ≠ approved |
| 4 | Toate aprobate și conforme | 80 can_receive_jobs; acceptarea nu verifică | eligibility unică | da | da | da | da | da | 9/9 | nu | check durată | n/a | 111–116 | eligibility | Ready = accept = dispatch |
| 5 | Aprobat, fără vehicul activ | 1 approved/active no_vehicle | fără curse | da | nu operațional | nu | nu | nu | no_vehicle | da | nu | după vehicul conform | 111, 065 | vehicles | no_vehicle |
| 6 | Permis expirat | view expired; 5 docs șofer expirate la activi | restricție job, restore după înlocuire | da | nu (app local) | azi poate vedea | azi poate accepta | fallback poate bloca | 8/9 | da | nu asigna | da după conform | 003, 007, 070 | expiry | accept respins |
| 7 | PCO expirat | același view | idem | da | nu local | azi poate | azi poate | fallback | 8/9 | da | nu | da | 071, 007 | expiry | idem |
| 8 | Asigurare expirată | 22 vehicle docs expirate la activi, mix | oprește doar vehiculul | da | depinde | azi poate | azi poate | fallback | vehicul 3/4 | da | nu pe acel vehicul | da | 008, 077 | vehicle compliance | alt vehicul rămâne |
| 9 | MOT certificat valid, operator-due depășit | live folosește expiry certificat | termen efectiv autoritate | da | poate | poate | poate | local poate avertiza | azi încă ok | nu | risc | după MOT nou | 078, 134 | MOT grant | due trecut = neconform |
| 10 | Vehicul scutit MOT | live cere tot MOT required | fără MOT fabricat; 8/8 | da | după review | după | după | după | 8/8 | nu | după | n/a | 107, 078 | dovadă scutire | scutire documentată |
| 11 | Sfârșit scutire MOT | neaplicat live | review / MOT cerut | da | poate opri | poate | poate | poate | 8/8→lipsă | da | check | după MOT | 107 | first registration | ziua următoare scutirii |
| 12 | V5C fără pagina 2 | upload unic acceptat | DRIVER_ACTION_REQUIRED | da | nu până complet | nu | nu | nu | incomplet | da | nu | după pagini | 009, 010 | App upload | missing page 2 |
| 13 | V5C fără pagina 3 | idem | idem | da | nu | nu | nu | nu | incomplet | da | nu | după | 009, 010 | App | missing page 3 |
| 14 | Model declarat greșit | catalog constrânge model_id; OCR mismatch 122 | nu activa până la confirmare | da | nu | nu | nu | nu | review | da | nu | după corecție | 027, 030 | OCR vs catalog | mismatch blochează |
| 15 | Culoare greșită | FK catalog; fără comparație V5C | comparație V5C/poză | da | review | review | review | review | review | da | n/a | după | 026, 055, 056 | OCR colour | grey/gray alias |
| 16 | An greșit | CHECK 2023–2026; nu compară V5C | an vs first registration separate | da | nu dacă an invalid | nu | nu | nu | n/a | da | nu | după | 014, 057, 059 | year rules | an 2022 respins în 2026 |
| 17 | Categorie greșită | 0 mismatch live; fără CHECK | DB respinge mismatch | da | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | 027, 067 | trigger categorie | insert mismatch eșuează |
| 18 | Electric greșit | is_electric din model, nu V5C | fuel verificat separat | da | review | după categorie | după | după | EV flag | da | n/a | după | 018, 031 | V5C fuel | hybrid nu devine EV |
| 19 | Keeper V5C diferit | nu blochează automat | autorizare separată | da | după DEC-009 | după | după | după | hire indicator | da | n/a | după hire | 032, 033, 080 | hire | keeper diferit ≠ fail automat |
| 20 | Lipsește autorizare hire | hire optional | condiționat DEC-009 | da | review | review | review | review | hire missing | da | n/a | după | 080 | DEC-009 | fără hire când keeper diferit |
| 21 | Autoritate necunoscută | OCR murdar | review, nu TfL implicit | da | nu până confirm | nu | nu | nu | review | da | nu | după | 047, 086 | authority list | unknown nu aplică TfL MOT |
| 22 | Autorități șofer/vehicul incompatibile | neimpus la accept | blocare cu motiv sau review DEC-019 | da | poate | azi poate | azi poate | local poate bloca | n/a | da | nu | după | 128, DEC-019 | authority | mismatch motiv |
| 23 | Două vehicule, unul neconform | required × total_vehicles | eligibilitate pe vehicul | da | poate | azi tot șoferul | azi | fallback tot șoferul | pe vehicul | da pe vehicul | pe vehicul | pe vehicul | 008 | eligibility vehicle | vehicul 2 conform rămâne |
| 24 | Suspendat | 0 suspended live | fără online/job | limitat | nu | nu | nu | nu | n/a | da | reasignare manuală | nu prin document | 006 | status | suspend rămâne după restore docs |
| 25 | Dezactivat | 5 inactive, niciunul online | idem | nu operațional | nu | nu | nu | nu | n/a | da | idem | nu | 006 | status | inactive |
| 26 | Activ, compliance eșuat | 20 approved/active fără can_receive_jobs | rămân aprobați, fără joburi | da | app poate bloca online | azi pot vedea | azi pot accepta | fallback nu | eșuat | da | nu | da | 005, 103 | accept | approved + expired = fără job |
| 27 | Document expiră + rezervare viitoare | 0 curse viitoare asignate | warning / reassign, fără anulare | da | poate | poate | nu dacă service_end după expiry | nu asigna | încă valid azi | da | at risk | n/a | 036, 037, 001 | future check | nu T-7 general |
| 28 | Înlocuire validă încărcată | pending până la review | pending nu restaurează | da | depinde de vechi | depinde | depinde | depinde | pending | da | check | nu încă | 088, 005 | current doc | pending ≠ restore |
| 29 | Înlocuire pending | vechiul approved poate rămâne | counter pe documentul curent | da | dacă vechiul valid | dacă | dacă | dacă | curent | nu extra | check | nu | 087, 020 | current doc | counter curent |
| 30 | Înlocuire respinsă | rejected photos există | rămâne neconform dacă vechiul e expirat | da | nu dacă expirat | nu | nu | nu | expired | da | nu | nu | 005 | review | reject |
| 31 | Restaurare după verificare | view recalculează; accept ignoră | restore automat eligibility | da | da | da | da | da | 9/9 | da optional | da | da | 005, 114 | eligibility | după approve înlocuire |
| 32 | Cursă BMW 7 cu i7 | offers cer model exact dacă e setat | 7 Series booking acceptă i7 | da | da | azi i7 poate să nu vadă | azi nu | azi nu | n/a | alertă poate greși | n/a | n/a | 015 | Cristi booking ids | i7 vede cursa 7 |
| 33 | Cursă S-Class cu EQS | EQS Executive | fără substituție | da | da | EQS nu vede S-Class | nu | nu | n/a | n/a | n/a | n/a | 017, 029 | categorie | EQS ≠ S-Class |
| 34 | Cursă Luxury generală | model null => orice Luxury inclusiv i7 | orice Luxury eligibil | da | da | da | da | da | n/a | da | n/a | n/a | 028 | oferte | i7 vede Luxury general |
| 35 | Rollover 01/01/2027 | year-3 ar deveni 2024–2027 | 4 ani, 2023–2027 | da | 2023 trebuie să rămână dacă restul ok | da | da | da | n/a | da dacă iese din politică | n/a | n/a | 013, 060 | DB+Admin+App | 2023 acceptat în 2027 |
| 36 | Rollover 01/01/2028 | year-3 => 2025–2028 | 2024–2028 | da | 2024 rămâne | da | da | da | n/a | da | n/a | n/a | 013 | year rules | 2023 iese în 2028 |
| 37 | Acceptare concurentă | overload app fără lock robust | un singur câștigător | da | da | da | unul | n/a | n/a | un eveniment | n/a | n/a | 119 | accept RPC | două acceptări, un ASSIGNED |
| 38 | Substituție identitate | p_driver_id client | imposibil | da | n/a | n/a | doar self | n/a | n/a | n/a | n/a | n/a | 114 | securitate | p_driver_id străin respins |
| 39 | Acces neautorizat document | bucket public + URL public | privat + owner; remediere amânată | da | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | 023 | security | URL public nu mai e suficient |
| 40 | Dispatch manual neconform | Admin live UNVERIFIED; local fallback can_receive_jobs | aceeași regulă ca acceptarea | n/a | n/a | n/a | n/a | respins cu motiv | n/a | n/a | n/a | n/a | 116, 122 | eligibility | dispatch = accept |
| 41 | Reminder T-7 fără restricție | 7 zile lipsește din config; nicio restricție T-7 | reminder 7 zile; șoferul rămâne eligibil | da | da | da | da | da | încă 9/9 | da T-7 | check doar dacă cursa trece de expiry | n/a | 001, 002, 004 | automation | T-7 notify, jobs ok |
| 42 | HEIC redenumit JPG | onboarding redenumește fără conversie | convertit sau respins explicit | da | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | 083 | App upload | HEIC preview+OCR |
| 43 | Online fără compliance | oferte nu cer online/compliance; 22 online | online ≠ eligible | da | poate fi online azi | azi poate vedea | azi poate | fallback | eșuat | n/a | n/a | n/a | 102, 103, 112 | eligibility | online + expired = fără accept |
| 44 | Trigger an blochează update vehicul vechi | UPDATE orice revalidează anul | status/compliance update permis | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | 058 | trigger | deactivate vehicul 2023 în 2027 |
| 45 | Go online cu documente expirate | App blochează local | același motiv ca eligibility server | da | nu | nu | nu | nu | expired | da | n/a | după | 003, 102 | App+server | motiv exact |
| 46 | Counterpart lipsă | App blochează onboarding; DB optional | după DEC-007 | da | după | după | după | după | nu în 9/9 dacă C | da | n/a | n/a | 075 | DEC-007 | required aliniat |
| 47 | Poze auto lipsă la șofer deja activ | 52/100 fără poză aprobată | indicator separat dacă DEC-005=B | da | da azi | da azi | da azi | da | nu în 9/9 | da optional | n/a | n/a | 081 | DEC-005 | poze nu sparg 9/9 fără decizie |
| 48 | Auto-confirm OCR câmp critic | ≥0.98 poate confirma | critice rămân review; official separat | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | 094, 034 | OCR | authority nu se auto-confirmă |
| 49 | Job alert către șofer neeligibil | notification backend cere RPC absent | alerte doar eligibili, aceeași funcție | da | n/a | alertă | n/a | n/a | n/a | da | n/a | n/a | 120 | notifications+RPC | neeligibil nu primește offer alert |
| 50 | Rezervare hourly/daily pe interval | ore/zile în oferte, nu în compliance | compliance pe toată durata | da | da | doar dacă interval ok | doar dacă | doar dacă | n/a | da | check end | n/a | 036, 127 | booking duration | daily care trece de expiry respins |

Nicio remediere nu a fost aplicată. Scenariile 38–39 sunt securitate amânată, rămân în matrice pentru blockere.
