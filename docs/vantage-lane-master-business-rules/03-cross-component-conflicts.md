# 03 — Conflicte între componente

Fiecare conflict trimite la ID-ul din inventarul `02`. Severitatea este operațională, nu un plan de implementare.

| ID conflict | Regulă | Conflict | Componente | Severitate |
|---|---|---|---|---|
| VL-BR-C01 | VL-BR-075, VL-BR-081 | Counterpart și 4 poze auto sunt obligatorii în Driver App și opționale în `required_documents` | Driver App vs DB | P1 |
| VL-BR-C02 | VL-BR-043 | Activarea Admin nu cere poză aprobată; 25/100 aprobați/activi au `profile_photo_status=pending` | Admin vs App | P1 |
| VL-BR-C03 | VL-BR-020, VL-BR-106 | Contoare diferite: 9 obligatorii vs poziții fleet vs poze în tab | Admin UI vs `driver_compliance_v3` | P2 |
| VL-BR-C04 | VL-BR-109 | `driver_compliance_v3` numără expirări pe orice rând, nu pe documentul curent | DB | P1 |
| VL-BR-C05 | VL-BR-008 | Un vehicul neconform blochează tot șoferul | DB vs business | P1 |
| VL-BR-C06 | VL-BR-112, VL-BR-114 | Ofertele nu cer compliance; acceptarea live nu verifică șofer/vehicul | Driver App vs DB | P1 operațional; P0 securitate amânat |
| VL-BR-C07 | VL-BR-117 | Vehiculul din ofertă nu este salvat/validat la acceptarea folosită de app | Driver App vs DB | P1 |
| VL-BR-C08 | VL-BR-113 | `driver_app_vehicle.can_receive_jobs` este adevărat cu un singur document auto aprobat | DB | P1 |
| VL-BR-C09 | VL-BR-078, VL-BR-134 | MOT live folosește expiry certificat; local TfL calculează 6 luni de la test, nu de la grant | Admin local vs DB vs regulă oficială | P1 legal |
| VL-BR-C10 | VL-BR-009, VL-BR-010 | V5C este un singur upload; paginile 2 și 3 nu sunt cerute | Driver App | P1 |
| VL-BR-C11 | VL-BR-059 | Anul e tratat ca `vehicles.year`; V5C first registration nu e regula de vârstă | DB vs document | DECISION + legal de clarificat |
| VL-BR-C12 | VL-BR-058 | Trigger-ul de an rulează la orice UPDATE pe `vehicles` | DB | P1 |
| VL-BR-C13 | VL-BR-002 | Reminder confirmat 30/15/7/1; config live are doar 30/15/1 și e oprit | Admin automation vs business | MISSING |
| VL-BR-C14 | VL-BR-043 | Profile photo obligatoriu în onboarding, nu în compliance | App vs DB | DECISION |
| VL-BR-C15 | VL-BR-083 | HEIC poate fi redenumit JPG fără conversie de pixeli | Driver App | P2 |
| VL-BR-C16 | VL-BR-047 | Autoritatea OCR este adesea text greșit, nu TfL/Hertsmere/Castle Point | OCR vs compliance | P1 |
| VL-BR-C17 | VL-BR-015 | Booking BMW 7 cere model exact dacă `vehicle_model_id` e setat; regula confirmată permite și i7 | DB offers vs business | P1; coordonare Cristi pentru booking ids |
| VL-BR-C18 | VL-BR-105 | `onboarding_status=review` la 98 șoferi deja aprobați | DB vs Admin | P3 |
| VL-BR-C19 | VL-BR-151 | GitHub `main` `3df063e` vs Render confirmat `63fa485` | Git vs deploy | UNVERIFIED live |
| VL-BR-C20 | VL-BR-115, VL-BR-116 | Admin local dispatch folosește eligibility/fallback; producția nu are RPC-ul | Admin vs DB | P1 |
| VL-BR-C21 | VL-BR-120 | Backend-ul de notificări local apelează `driver_job_eligibility`, absent în producție | Notification backend vs DB | P1; deploy live UNVERIFIED |
| VL-BR-C22 | VL-BR-013, VL-BR-057 | La 01/01/2027, `year-3` ar accepta 2024–2027; politica confirmată cere 2023–2027 | DB/Admin/App vs business | P1 imminent |
| VL-BR-C23 | VL-BR-055 | DB `grey`; unele ecrane Admin afișează `Gray` și omit Champagne pe un tabel | Admin UI vs DB | P2 |
| VL-BR-C24 | VL-BR-072 | Driver App tratează permisul ca dovadă de identitate; DB cere `proof_of_identity` ca tip separat | App vs DB | P1 |
| VL-BR-C25 | VL-BR-003 | Go online verifică documente expirate local; ofertele și acceptarea live nu | Driver App vs DB | P1 |
| VL-BR-C26 | VL-BR-018 | EV este etichetă de model; V5C `fuel_type` nu actualizează identitatea electrică | OCR vs catalog | P2 |
| VL-BR-C27 | VL-BR-036 | Ofertele arată curse PENDING; acceptarea nu compară expirarea cu sfârșitul serviciului | DB vs business | P1 |
| VL-BR-C28 | VL-BR-098 | Auto-confirm OCR la încredere ≥ 0.98 poate confirma câmpuri fără review | Admin local vs business VL-BR-034 | P1 |

## Dependențe customer-facing, neinspectate aici

Identificatorii de model/categorie din booking trebuie să rămână compatibili. Orice tabel de substituție 7 Series ↔ i7 trebuie coordonat cu Cristi, fără a schimba website-ul, Customer App sau pricing în această fază. Catalogul customer-facing nu se modifică.

## Medii

Admin GitHub `main` `3df063e` nu este presupus identic cu Render `63fa485`. Driver App de pe disc este înaintea commit-ului `51b4115`. Backend-ul de notificări din Cursor-Projects conține apelul RPC; instanța deployată este UNVERIFIED.
