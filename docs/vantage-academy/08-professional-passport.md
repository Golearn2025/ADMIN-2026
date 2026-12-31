# Professional passport și badges

**Propunere de read-model.** Nu există passport Academy.  
Passport-ul **agregă**; nu devine SSOT pentru bookings, GPS sau training.

Reguli:

- Years of service ≠ annual training completion.
- Historical certificates ≠ current accreditation status.
- Booking duration ≠ verified driving time.
- Fără identități de pasageri, destinații private sau detalii confidențiale de cursă.

## Badge rules (propunere)

- Criterii obiective, versionate.
- Emitere cu istoric.
- Corecție legitimă: revoke/reissue auditat, nu ștergere tăcută.
- Un badge nu acordă job eligibility.

## Metrici

### Annual Academy certificates
- **Sursă autoritativă:** viitor `academy_certificates` + renewal cycle.
- **Verificabil azi:** nu; Academy nu există.
- **Calcul:** certificat issued pe ciclul anual, nerevocat.
- **Calitate:** n/a până la implementare.
- **Corecție:** revoke + reissue.
- **Privacy:** titlu curs, dată, versiune; fără răspunsuri examen.
- **Vizibilitate:** driver + Admin; public doar prin verificare token, fără PII.

### Years of service badges
- **Sursă:** de decis. Candidați verificați: `drivers.created_at`, primul `booking_legs.assigned_at` / primul `completed_at`.
- **Verificabil azi:** parțial; datele există, formula nu e aprobată.
- **Calcul:** ani întregi de la data aprobată, Europe/London.
- **Calitate:** `created_at` poate precede activitatea reală.
- **Corecție:** dacă data sursă se corectează, badge-ul se reevaluează auditat.
- **Privacy:** publicabil ca treaptă (1/3/5 ani), fără istoric de curse.
- **Vizibilitate:** poate fi public pe passport; BUSINESS DECISION.
- **Separare:** nu depinde de training anual.

### Training hours
- **Sursă:** viitor progress/completion Academy.
- **Verificabil azi:** nu.
- **Calcul:** doar ore Academy înregistrate; nu booking hours.
- **Privacy:** intern sau passport, fără conținut lecție.
- **Vizibilitate:** driver + Admin.

### Completed journeys
- **Sursă:** `booking_legs` cu `status` completed și `completed_at`, `assigned_driver_id`.
- **Verificabil azi:** da, ca număr de legs finalizate; definiția „completed” trebuie confirmată pe enum-ul live.
- **Calcul:** count legs completed, fără cancelled.
- **Calitate:** reassign / duplicate legs; `deleted_at`.
- **Corecție:** recount din booking SSOT.
- **Privacy:** doar agregat.
- **Vizibilitate:** driver + Admin; public doar agregat dacă se aprobă.

### Verified driving hours
- **Sursă posibilă:** timestamps operaționale + GPS `driver_location_history`.
- **Verificabil azi:** **nu** ca „verified driving time”. Există `started_at`, `passenger_onboard_at`, `completed_at`, `duration_min`, dar `duration_min` este durată de booking/estimare, nu dovadă de condus.
- **Calcul:** neaprobat. Interzis să se folosească durata booking ca ore verificate.
- **Calitate:** GPS incomplet; sampling.
- **Privacy:** GPS brut nu e public.
- **Vizibilitate:** amânat până la regulă de verificare.

### Passenger journey hours
- **Sursă:** `passenger_onboard_at` → `completed_at` pe `booking_legs`.
- **Verificabil azi:** parțial; câmpurile există în types; completitudinea live nu a fost măsurată în Phase 0B.
- **Calcul:** sumă intervale cu ambele timestampuri; exclude cancelled.
- **Limitare:** tot nu este „verified driving hours”.
- **Privacy:** agregat.
- **Vizibilitate:** Admin + driver.

### Waiting hours
- **Sursă:** `booking_leg_wait_events` (`wait_from`, `wait_to`) și/sau `waiting_started_at` / `waiting_until`.
- **Verificabil azi:** parțial; tabelele există; calitatea evenimentelor neverificată aici.
- **Calcul:** sumă intervale închise.
- **Privacy:** fără motiv de wait dacă e sensibil; agregat.
- **Vizibilitate:** Admin + driver.

### Verified mileage
- **Sursă:** `driver_location_history` + `gps_distance_m` din migrarea `20261222080000_driver_location_history_v1.sql`; `booking_legs.distance_miles` este distanță de cursă, nu neapărat GPS verificat.
- **Verificabil azi:** nu ca verified mileage. GPS e pentru trip replay/disputes.
- **Calcul:** neaprobat.
- **Privacy:** traseul brut nu e public; destinațiile nu se publică.
- **Vizibilitate:** amânat.

### Airport transfers
- **Sursă:** `booking_legs` / bookings cu câmpuri aeroport (`arrival_airport_iata`, `departure_airport_iata`, `flight_number`) — types booking.
- **Verificabil azi:** parțial; există câmpuri; regula „ce contează airport transfer” e decizie.
- **Calcul:** count legs completed cu aeroport, fără a publica zborul.
- **Privacy:** fără flight number public.
- **Vizibilitate:** agregat.

### Corporate assignments
- **Sursă:** `bookings.booking_type` și/sau organizație client. Enum-ul exact de corporate nu a fost închis în acest audit.
- **Verificabil azi:** nu încă, până se confirmă maparea.
- **Privacy:** fără nume client.
- **Vizibilitate:** agregat după decizie.

### Customer rating aggregates
- **Sursă:** `booking_ratings.rating`; `drivers.rating_average`, `rating_count`; RPC `recalculate_driver_rating`.
- **Verificabil azi:** da, ca agregat existent.
- **Calcul:** media deja stocată; nu republica `comment`.
- **Privacy:** comentariile pot conține PII; passport = doar agregat.
- **Vizibilitate:** Admin; public doar dacă owner aprobă.

### Punctuality
- **Sursă posibilă:** `scheduled_at` vs `arrived_at_pickup`.
- **Verificabil azi:** parțial; câmpurile există; regula de întârziere nu e aprobată.
- **Calcul:** neaprobat.
- **Privacy:** fără adresă pickup publică.
- **Vizibilitate:** Admin.

### Cancellation metrics
- **Sursă:** `booking_legs.cancelled_at`, `cancelled_by`, `cancel_reason`; RPC `driver_cancel_job`.
- **Verificabil azi:** da ca evenimente; atribuirea „vina șoferului” e decizie.
- **Privacy:** fără cancel notes publice.
- **Vizibilitate:** Admin + driver propriu.

### Specialist certifications
- **Sursă azi:** Q6 autodeclarat — **nu** e verified.
- **Sursă viitoare:** certificate Academy specialist + documente compliance dacă owner leagă.
- **Verificabil azi:** nu ca specialist certification.
- **Vizibilitate:** după dovadă.

### Professional development records
- **Sursă:** viitor completions Academy + Q6 ca self-declared history.
- **Verificabil azi:** doar self-declared Q6 și submissions profil.
- **Vizibilitate:** Admin + driver.

## Years of service vs training vs accreditation

| Concept | Ce dovedește | Ce nu dovedește |
|---|---|---|
| Years of service | Vechime după formulă aprobată | Că trainingul anual e la zi |
| Annual certificate | Completion pe un ciclu | Acreditare curentă |
| Current accreditation | Status operațional Academy, dacă e aprobat | Job eligibility |
| Badge | Criteriu obiectiv versionat | Drept de payout sau dispatch |

## Snapshot

Un passport snapshot, dacă se creează, se poate regenera din surse. Corecțiile istorice se fac pe sursă sau prin award correction, nu prin editarea tăcută a unui număr public.
