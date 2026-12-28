# 23 — Faza 1: rollout producție

**Nu aplicați fără autorizare explicită.**  
Această instrucțiune este pregătită local. Producția nu a fost modificată.

## De ce este urgent

Azi producția acceptă 2023–2026 prin `current_year - 3`.
La 01/01/2027, dacă regula rămâne neschimbată, intervalul devine 2024–2027.
Politica aprobată pentru 2027 este **2023–2027**.
Live: 23 vehicule 2023.

CHECK-ul actual `vehicles_year_valid` se reevaluează la UPDATE. Un vehicul 2023 ar putea deveni needitabil după rollover, inclusiv pentru dezactivare.

## Ordine recomandată

1. Backup schemă + `vehicles`.
2. Aplicați `supabase/migrations/20261228120000_vehicle_age_policy_v1.sql` în producție, după aprobare.
3. Verificați:
   - `driver_app_vehicle_years` = 2023–2026 cât timp anul London este 2026
   - `driver_app_vehicle_catalog.max_age_years` = 3 în 2026
   - un UPDATE de status pe un vehicul 2023 reușește
   - un INSERT cu 2022 este respins
4. Deploy Admin cu politica locală de ani, culori și statistici EV.
5. Driver App instalat citește `max_age_years` din catalog. După migrare, view-ul returnează lookback-ul efectiv, deci versiunile existente rămân compatibile fără a permite 2022 în 2026.
6. Release Driver App cu dropdown-ul Europe/London, după migrare.
7. Nu activați Faza 2 în același release dacă Faza 1 nu este verificată.

## Compatibilitate

- În 2026, comportamentul vizibil rămâne 2023–2026.
- Catalogul de 19 modele nu se schimbă.
- Culorile aprobate rămân aceleași. Admin normalizează `gray` la `grey`.
- `first_registration_date` este nullable și nu schimbă anul declarat.
- Website / pricing / customer catalogue: neatinse.

## Verificări de dată, după deploy, fără a schimba ceasul producției

Politica a fost testată local cu date controlate, inclusiv 31/12/2026, 01/01/2027 și 01/01/2028.
În producție, verificați doar intervalul zilei curente și că 2022 rămâne respins.

## Rollback

1. Opriți release-ul Admin/App dacă este necesar.
2. Rulați `supabase/migrations/rollback/20261228120000_vehicle_age_policy_v1_rollback.sql`.
3. Rollback-ul restaurează `year-3`, trigger-ul vechi și CHECK-ul vechi.
4. Nu rulați rollback-ul după 01/01/2027 fără plan pentru vehiculele 2023.

## Blockere care rămân

- Migrarea nu este aplicată.
- Admin/App nu sunt deployate.
- Eligibility unică și compatibilitatea 7 Series/i7 rămân Faza 6.
- Securitatea P0 rămâne blocker separat de release.
