# Phase 6C MOT official rules

This note records the official sources used for Phase 6C. It does not activate enforcement.

## TfL

Sources:

- Taxi Private Hire Vehicle Licensing Inspection Manual, Version 20, March 2026. https://content.tfl.gov.uk/vehicle-licence-inspection-manual.pdf
- Private Hire Vehicles (London PHV Licences) Regulations 2004, Schedule 1 paragraph 2 and licence condition 8.

Documented contradiction:

- Manual introduction, page 6: taxis and private hire vehicles more than 12 months from the date of manufacture require two MOT tests.
- Manual section 1.5, page 16: taxis must obtain an MOT 12 months from the date of first registration.
- PHV Regulations 2004: the first MOT is not required at inspection if the vehicle was first registered within the 12 months ending with the inspection date.

Implemented London PHV rule:

- Exemption date is first registration plus 12 calendar months.
- Manufacture year is never converted into a complete first registration date.
- If first registration is missing, the result is Needs date check.
- After exemption, if MOT was required at grant, the second MOT is due 6 calendar months from the current grant date.
- Issue date and start date are stored separately and are not treated as grant date.
- If grant date cannot be established, the result is Needs rule review.
- The MOT certificate expiry remains separate from the operator due date.
- Successive six-month terms are not generated automatically.

If the vehicle becomes 12 months old during a licence that was granted while MOT was not required, PHV licence condition 8(2) does not impose the rolling six-month MOT condition for that licence. The inspection manual still requires MOT once the vehicle is more than 12 months old. That contradiction is recorded as Needs rule review unless a current MOT exists from after the exemption end date.

Taxi and PHV are not assumed to share every inspection sentence. London PHV calculations follow the PHV Regulations first-registration rule, with the manufacture wording recorded as a remaining official contradiction.

## Hertsmere

Source: Hackney Carriage and Private Hire Licensing Policy 2025-2030, section 5.5, adopted 26/11/2025.

- MOT plus compliance test.
- Vehicles under 6 years: one MOT a year, within 14 days of application.
- Vehicles over 6 years: two MOTs a year; the second is 6 months after grant of the licence.
- Age is calculated from first registration.
- Appendix C also says vehicles over 8, if permitted to continue, must undergo an MOT every 6 months. That appendix wording is recorded as a remaining official contradiction with section 5.5.7. The implemented engine follows section 5.5.7 of the adopted 2025-2030 policy.

## Castle Point

Source: Hackney Carriage and Private Hire Licensing Policy 2022-2027, conditions 8.10-8.12.

- Vehicles over three months old must hold a valid MOT.
- MOT issued within 10 working days of inspection.
- Age intervals used by the current engine: annual up to 7 years, 6 months from 7 to 10, 4 months after 10.

## Surrey Heath

Source: Hackney Carriage and Private Hire Licensing Policy, current published vehicle requirements.

- PHV: valid MOT if the vehicle is more than three years old.
- Taxi: valid MOT if the vehicle is more than 12 months old.
- Council vehicle test no more than 8 weeks before grant or renewal.
- Second council test for vehicles over 6 years, 5 to 7 months before licence expiry.
- The national MOT certificate remains required for PHVs more than 3 years old and taxis more than 12 months old.
- TfL grant-plus-six is not applied. The engine keeps certificate expiry unless a named verified MOT interval exists.

## Reigate and Banstead

Sources:

- Current vehicle application guidance using first registration age.
- October 2024 policy PDF: MOT within 28 days for a new application; vehicles under 3 years need a current MOT unless brand new and under 1,000 miles; older vehicles have inspections 6 months apart; vehicles 7 years or older historically needed three inspections.

Current application pages: vehicle age from first registration; MOT within 28 days for a new application, including vehicles under 3 years unless brand new and under 1,000 miles; vehicles over 3 years need an interim check 6 months from licence start; vehicles over 7 years on renewal need interim checks at 4 and 8 months.

Contradiction: the October 2024 policy PDF describes mechanical inspections 6 months apart for vehicles aged 3-6 and three inspections 4 months apart for vehicles 7 years and over. The current application tables use start-date interim checks and a different age split. No invented Reigate interval is applied. The engine keeps certificate expiry unless a named verified rule exists. Missing first registration is Needs date check.

## Other authorities

If an authority cannot be normalised, the engine does not apply TfL rules. The remaining limitation is Needs rule review or certificate expiry, depending on the available dates.
