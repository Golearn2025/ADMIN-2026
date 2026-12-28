# 14 — Rezervări viitoare și compliance

VL-BR-036: o rezervare viitoare nu se asignează dacă compliance expiră înainte de finalul serviciului.  
VL-BR-037: nu se anulează automat rezervările existente.  
VL-BR-001: nu există restricție generală T-7. Verificarea este pe rezervare, nu o blocare generală a șoferului.

## Observat 28/12/2026

- Curse viitoare asignate, neîncheiate: 0
- Eligibilitatea nu se evaluează pe `scheduled_at` + durată/ore/zile/`end_at`
- Ofertele arată PENDING cu pickup după now-1h
- Nu există flux Admin „future bookings at risk” verificat
- Nu s-au creat, acceptat sau anulat rezervări
- Nu se modifică booking-ul client

## Tipuri

| Tip | Check pe toată perioada | Status |
|---|---|---|
| Point to point | nu | MISSING |
| Hourly / daily | ore/zile în oferte, nu în compliance | MISSING |
| Return / multi-leg | fiecare leg ofertat separat | MISSING / UNVERIFIED |
| Fleet | sumar pe categorie | UNVERIFIED |
| Deja acceptată | nu se reevaluează la expirare | MISSING; warning, nu anulare |
| În desfășurare | nu se întrerupe automat | corect să nu se anuleze orbește |

Statusuri leg: PENDING, ASSIGNED, ACCEPTED, EN_ROUTE, ARRIVED, STARTED, COMPLETED, CANCELLED, ONBOARD, IN_PROGRESS.

## Țintă

- La asignare/acceptare: `as_of = service_end` (sau scheduled_at dacă durata e necunoscută, marcat review)
- Admin vede rezervările la risc, cu motiv
- Acțiuni: avertizare, reasignare manuală; fără anulare automată
- Șoferul rămâne eligibil pentru curse care se termină înainte de expirare
- Păstrează alertele booking existente. VL-BR-035

Dependență customer-facing: durata și `end_at` vin din contractul de booking; nu se schimbă website-ul aici. Dacă durata lipsește, se documentează pentru coordonare Cristi.
