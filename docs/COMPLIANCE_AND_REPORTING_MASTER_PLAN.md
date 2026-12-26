# Vantage Lane — Compliance, Operations & Reporting Master Plan

Company: Vantage Lane Ltd  
TfL operator licence: 12165  
Licensed simultaneous capacity: 10 vehicles

This plan extends the existing Admin. It does not create a separate application or reporting database. Driver App upload, manual expiry dates, Admin approval, booking assignment, GPS, Client App, Kiosk, Stripe and notifications stay unchanged.

Official TfL requirements are marked **REG**. Vantage Lane operational fields are marked **VL**.

## 1. What already exists and is reused

| Area | Existing source |
|---|---|
| Drivers list / profile | `drivers`, `admin_drivers_list_v4`, `admin_driver_profile_v4` |
| Vehicles | `vehicles`, Admin Vehicles page |
| Driver documents | `driver_documents.licence_number`, `issuing_authority`, `expiry_date`, `file_url` |
| Vehicle documents | `vehicle_documents` same columns |
| Optional driver operator licence | `drivers.operator_licence_*` |
| Structured OCR layers | `document_field_sets` (`declared`, `ocr_extracted`, `admin_confirmed`, `officially_verified`) |
| Extraction review | `admin_document_extraction_v1`, `admin_driver_review_queue_v1` |
| DVLA check history | `dvla_licence_checks` (codes encrypted, single-use) |
| Bookings | `admin_booking_list` |
| Financials | existing payments, payouts, refunds, earnings views |
| Staff login | `organization_members`, Team & Roles |
| Auth | `requireDocumentStaff`, `auth.uid()`, organisation scope |
| Tables UI | `DataTableShell`, page size 20, UK dates DD/MM/YYYY, Europe/London |

## 2. Field map

### Driver register (TfL form + extras)

| Field | Table / column | UI | API | Missing? | Source | Validation | Reports |
|---|---|---|---|---|---|---|---|
| Photograph | `drivers.profile_photo_url` | Driver profile | existing | no | Driver App / Admin | existing photo review | Driver Register |
| Surname | `drivers.last_name` | Drivers | existing | no | declared | required | Driver Register, TfL weekly |
| First and middle names | `drivers.first_name` | Drivers | existing | no | declared | required | Driver Register, TfL weekly |
| Address | `compliance_driver_register.address`, fallback OCR driving licence / PCO | Driver Register | `/api/admin/compliance/drivers` | additive | Admin / OCR confirmed | no invent | Driver Register |
| Post code | `compliance_driver_register.postcode` | Driver Register | same | additive | Admin | UK postcode if present | Driver Register |
| Date of birth | `compliance_driver_register.date_of_birth`, fallback `driver_profile_extended.date_of_birth`, OCR | Driver Register | same | additive Admin copy | declared / OCR | date | Driver Register |
| National Insurance number | `compliance_driver_register.national_insurance_number` | Driver Register | same | additive | Admin | format if present; restricted | Driver Register |
| PHV licence number | `driver_documents.licence_number` where `pco_licence` | Documents + Register | existing + register | no | Driver / Admin | required for TfL weekly | Driver Register, TfL weekly |
| Call sign | `compliance_driver_register.call_sign` | Driver Register | same | additive | Admin | optional | Driver Register |
| Date first available | `compliance_driver_availability_periods.started_on` | Driver Register | same | additive | Admin | date | Driver Register, capacity |
| Date of leaving | `compliance_driver_availability_periods.ended_on` | Driver Register | same | additive | Admin | date | Driver Register |
| Copy of driving licence | `driver_documents` `driving_licence.file_url` | Documents | existing | no | Driver App | file present | Inspection pack |
| Copy of PHV licence | `driver_documents` `pco_licence.file_url` | Documents | existing | no | Driver App | file present | Inspection pack |
| Restart / finish dates | availability periods | Driver Register | same | additive | Admin | historical rows | Driver Register |
| PHV issuing authority | `driver_documents.issuing_authority` | Documents | existing | no | Driver / Admin | TfL / council bucket | Verification, weekly |
| PHV issue / expiry | OCR / `pco_licence.expiry_date` | Documents | existing | issue additive in field sets | OCR / Admin | expiry required | Verification |
| DVLA licence number / dates | driving licence document + field sets | Document Intelligence | existing | no new SSOT | OCR / Admin | existing | Verification |
| DVLA check code history | `dvla_licence_checks` | Document Intelligence | existing | no | Admin | single-use, encrypted | Verification |
| Right to work | `compliance_driver_register.right_to_work_*` | Driver Register | same | additive | Admin | where applicable | Driver Register |
| Last verification / result / by | `licence_verifications` | Licence Verification | `/api/admin/compliance/verifications` | additive | Admin | actor from auth | Verification report |

### Vehicle register

| Field | Table / column | Missing? | Source |
|---|---|---|---|
| Make / model / registration | `vehicles.make`, `model`, `license_plate` | no | existing catalog |
| Colour | `vehicles.color_id` + `compliance_vehicle_register.colour` | colour name additive | existing + Admin |
| Registered keeper name / address | OCR V5C + `compliance_vehicle_register` | additive Admin copy | V5C / Admin |
| Start / ceased date | `compliance_vehicle_availability_periods` | additive | Admin |
| MOT / insurance / V5C copies | `vehicle_documents.file_url` | no | Driver App |
| PHV vehicle licence number / authority / dates | `vehicle_documents` `phv_licence` + field sets | no new SSOT | existing |
| Insurance policy/certificate number, provider, dates, hire & reward, covered drivers/vehicles | field sets `insurance_certificate` + vehicle document expiry | SSOT remains documents | OCR / Admin |
| MOT number / test / expiry | field sets `mot_certificate` + `mot_certificate.expiry_date` | SSOT remains documents | OCR / Admin |
| V5C details | field sets `v5c_logbook` | no | OCR / Admin |
| Verification | `licence_verifications` | additive | Admin |

TfL MOT interval rules stay separate from ordinary annual MOT expiry. Eligibility rules are not changed in this phase.

### Booking register (12 TfL columns)

| # | Field | Existing source | Gap |
|---|---|---|---|
| 1 | Person accepting booking | not stored as actor | snapshot `accepted_by_name` |
| 2 | Date of booking | `admin_booking_list.created_at` | none |
| 3 | Date of journey | `start_at` / `scheduled_at` | none |
| 4 | Customer name | `customer_first_name`, `customer_last_name` | none |
| 5 | Telephone | `customer_phone` | none |
| 6 | Place of collection | `pickup_address` | none |
| 7 | Main destination | `dropoff_address` | postcode from `booking_leg_locations` when present |
| 8 | Fare quoted | `display_price_pence` / financial snapshot | distinguish quoted vs paid |
| 9 | Person dispatching | not stored as actor | snapshot `dispatched_by_name` |
| 10 | Driver full name and PHV licence | `driver_name` live | must snapshot licence at journey time |
| 11 | Vehicle registration | `vehicle_plate` live | must snapshot; never use driver's current vehicle later |
| 12 | Sublet operator | missing | `booking_journey_snapshots` + subcontractors |

Historical reports read `booking_journey_snapshots`. Live booking pages stay on `admin_booking_list`.

### Staff & DBS

Existing Team users are reused. New table `compliance_staff_register` stores DBS fields only for people who accept bookings or dispatch. Restricted access.

### Operational cases

Complaints, compliments, lost & found and incidents share `ops_cases`, `ops_case_events`, `ops_case_attachments`. Each case has an automatic reference, authenticated creator, timestamps, assignment, notes, evidence, status history.

## 3. New additive tables

- `compliance_operator_profile`
- `compliance_driver_register`
- `compliance_driver_availability_periods`
- `compliance_vehicle_register`
- `compliance_vehicle_availability_periods`
- `compliance_staff_register`
- `ops_cases`
- `ops_case_events`
- `ops_case_attachments`
- `ops_reference_counters`
- `booking_journey_snapshots`
- `licence_verifications`
- `compliance_subcontractors`
- `compliance_subcontracted_bookings`
- `operator_compliance_items`
- `operator_inspections`
- `report_versions`

Views (SSOT for Admin lists):

- `admin_compliance_overview_v1`
- `admin_driver_register_v1`
- `admin_vehicle_register_v1`
- `admin_ops_cases_v1`
- `admin_staff_register_v1`
- `admin_licence_verification_v1`
- `admin_booking_register_v1`
- `admin_fleet_capacity_v1`
- `admin_report_history_v1`

## 4. Admin structure

Compliance: Overview, Document Intelligence, Licence Verification, Driver Register, Vehicle Register, Staff & DBS, Complaints & Compliments, Lost & Found, Incidents, Subcontractors, Operator Compliance, Inspections.

Reports remains the last menu section: centre plus TfL, Financial, Driver, Vehicle, Operational, History. Document extraction stays available.

Existing Drivers, Vehicles, Bookings and Financials pages are reused.

## 5. Phases

### Phase 1 — Master plan
Scope: this document. No production change.

### Phase 2 — Structured compliance data
Already started: document field layers, register columns on documents, operator licence extras. Remaining: driver/vehicle register extras and availability periods.

### Phase 3 — OCR
Already started: RapidOCR, review queue, extraction list. Remaining later: insurance Certificate number parser, then rescan. OCR never overwrites approved data.

### Phase 4 — Licence verification dashboard
Manual workflow first. Official TfL/DVLA automation only through supported methods. Check intervals configurable later. Eligibility unchanged.

### Phase 5 — Booking snapshots, availability, subcontracting
Write snapshots when Admin records a journey assignment. Do not invent staff actors. Capacity 10. Do not treat every online driver as TfL-available.

### Phase 6 — Operational registers
Staff, complaints, compliments, lost & found, incidents, operator compliance, inspections, quick actions.

### Phase 7 — Export engine
Shared CSV, real XLSX, PDF, print. Formula-injection protection. Permission checks.

### Phase 8 — Reports Centre, TfL weekly, inspection pack
Monday previous-week draft. Missing rows stay listed. No automatic TfL submission.

### Phase 9 — Driver, vehicle, financial, operational presets
Presets over shared queries, not duplicate databases.

### Phase 10 — Automations and release
Reminders, regression, Render only after explicit approval.

## 6. Permissions

- Authenticated Admin staff: root / owner / admin.
- Actor IDs come from server `auth.uid()`, never from the client body.
- DBS and NI fields stay on restricted endpoints.
- Historic records are not deleted.
- Exports respect organisation scope.

## 7. Rollback

New tables and views are additive. Rollback is drop of the new objects only. Existing Driver App views, eligibility, GPS and buckets are not modified.

## 8. Out of scope until approved

- Production Render deploy
- Automatic TfL portal submission
- Official live TfL/DVLA website scraping
- Eligibility rule changes
- Driver App changes
- Class A signed-URL / GPS work
