# 13 — Expirare și automatizări

## Confirmat

- Fără restricție generală T-7. VL-BR-001.
- Reminder 30, 15, 7, 1. VL-BR-002.
- Restricție după termenul efectiv. VL-BR-003.
- Reminder ≠ restricție. VL-BR-004.
- Restaurare automată după înlocuire conformă. VL-BR-005.
- Suspend/deactivate rămân. VL-BR-006.
- Reutilizează automatizările. VL-BR-022.

## Azi

| Eveniment | Producție | Local |
|---|---|---|
| Aproape de expirare | regulă există, oprită, 30/15/1 | preview Admin; zile fără 7 |
| Expirat | view `expired`; can_receive_jobs false | același view |
| MOT operator-due depășit | compliance folosește certificate expiry | calculează operator due |
| Vehicul prea vechi | is_valid_year; CHECK 3 ani | aceeași regulă |
| Înlocuire încărcată | rând nou; 0 replaces | replace în app |
| Înlocuire pending | nu restaurează | review manual |
| Înlocuire aprobată | view se recalculează | acceptarea live ignoră view |
| Cont | rămâne approved/active | API nu dezactivează automat |

Driver App: go online eșuează pe documente locale expirate. Nu înlocuiește controlul server la acceptare.

## Dată

Țintă: valabil inclusiv în ziua expiry, Europe/London. MOT local folosește London date. View-ul folosește `now()`. VL-BR-123.

Termen efectiv = minimul dintre expiry document, MOT operațional pe autoritate, PHV, asigurare, vârstă vehicul.

## După termen

Marchează expirat, recalculează, restricționează joburile, notifică, arată motivul exact. Nu dezaproba automat. Nu anula curse existente.

## Înlocuire

Upload nu restaurează până documentul nou e conform. Apoi restore automat dacă restul e ok. Păstrează istoricul. Documentul curent trebuie selectat autoritativ. VL-BR-087.

## Notificări existente de reutilizat

- Admin: `notification_automation_rules`, enqueue, inbox Documents, preview candidați expirare, istoric trimiteri
- Backend notificări: OneSignal, email Resend `driver_document_expiring_v1`, preferințe, retry, idempotency, logs
- Cascade notification backend: evenimente booking/driver, SMTP/OneSignal
- Driver App: inbox, push, deep link
- Cron live: dispatch reminder, flight, waves, quotes, membership, GPS. **Fără** cron expirare documente

Nu crea sistem paralel. Nu trimite notificări în această fază. Nu porni automatizările fără aprobare de release.

Șabloanele live spun că după expirare șoferul nu va mai putea primi joburi noi; acceptarea live nu garantează asta. Aliniază textul cu enforcement-ul real înainte de pornire.
