import assert from "node:assert/strict";
import test from "node:test";
import { classifyDocumentText, documentTypeMismatch } from "./classify";
import { extractDocument } from "./extraction";
import { parseDocumentText } from "./parsers";
import { evaluateHireAndReward } from "./parsers/insurance";
import { normalizeLicenceAuthority } from "./authority";

const CALIBRATION = {
  v5cKeeper: `
UNITED KINGDOM REGISTRATION CERTIFICATE V5C
Registration number VL22 TST
Registered keeper
SAMPLE CARS LTD
1 TEST STREET
LONDON
TW8 0AT
Document reference number 1234 567 8901
`,
  v5cVehicle: `
Vehicle details
A Registration number VL22 TST
B Date of first registration 30 04 2026
D.1 Make MERCEDES-BENZ
D.3 Model E CLASS
R Colour BLACK
Document reference number 1234 567 8901
`,
  tflDriver: `
Transport for London
LICENCE
to act as a private hire driver in London
Name: Mr ALEX SAMPLE
Licence number: 283940
Date of issue: 19 November 2025
Expiry date: 25 November 2028
Current address of licensee: 1 TEST STREET LONDON
`,
  hertsmerePaper: `
HERTSMERE BOROUGH COUNCIL
Private Hire Driver Licence
Licence Number 5527
ALEX SAMPLE
1 TEST STREET LONDON
This Licence shall remain in force for the period
17TH MARCH 2025
until
16TH MARCH 2028
`,
  hertsmereCertificate: `
HERTSMERE
Private Hire Driver Licence - 6210
ALEX SAMPLE
1 TEST STREET
LONDON
This Licence shall remain in force until the expiry date of 6 October 2028
Date of grant: 7 October 2025
`,
  castlePointDriver: `
Private Hire Driver Licence (Restricted) PHRD287
Castle Point Borough Council
Commences: 01/07/2024 Expires: 30/06/2027
NAME & ADDRESS OF LICENCE HOLDER
ALEX SAMPLE
1 TEST STREET
`,
  tflPhv: `
Transport for London
LICENCE
to act as a private hire vehicle in London
Licence Number: 500869
Date of Issue: 07 October 2026
Expiry Date: 06 October 2027
VRM: VL22TST
Manufacturer's Make: MERCEDES BENZ
Manufacturer's Model: E CLASS
Licensed to Carry: 4
`,
  hertsmerePhv: `
HERTSMERE
Private Hire Vehicle Licence - 6509
EXPIRY DATE: 4 January 2027
Reg: VL22TST
Make: Mercedes
Model: V220
Colour: Black
Date of grant: 5 January 2026
`,
  castlePointPhv: `
Restricted Private Hire Vehicle Licence RPH112
Castle Point Borough Council
Commences: 19/12/2026 Expires: 18/12/2027
Registration Number: VL22TST
Manufacturer: MERCEDES
Model: V300
Colour: BLACK
AN EXEMPTION CERTIFICATE IS LINKED TO THIS VEHICLE
`,
  reigatePhv: `
Reigate & Banstead Borough Council
LICENCE FOR PRIVATE HIRE
Licence No: 26/02263/PHV
Vehicle Registration No: VL22TST
Make and body type: MERCEDES-BENZ V 300
This licence shall have effect from 20 July 2026 and shall expire on 19 July 2027
`,
  surreyHeathPhv: `
SURREY HEATH BOROUGH COUNCIL
PRIVATE HIRE VEHICLE LICENCE
Licence Number PHV 399
the proprietor of a private hire vehicle bearing the registration number VL22TST and licensed to carry 7 persons, do hereby license such vehicle for private hire, such licence to be in force from the date hereof until 14 April 2027
9 April 2026
`,
  surreyHeathDriver: `
SURREY HEATH BOROUGH COUNCIL
PRIVATE HIRE DRIVER LICENCE
Licence Number PHD 511
Mr ALEX SAMPLE of 1 TEST STREET LONDON
such licence to be in force from the date hereof until 15 April 2027
Dated this 16 April 2024
`,
  mot: `
MOT test certificate
Registration number VL22TST
Pass
Date of the test 27.08.2026
Expiry date 26.08.2027
MOT test number 8124 5405 6977
VT20/2.0
`,
  haven: `
HAVEN
CERTIFICATE OF MOTOR INSURANCE
Certificate No. HVNTX-1001
1. Registration/VIN of vehicle. VL22TST
3. Policyholder. ALEX SAMPLE
4. Effective date of the commencement of insurance 10/08/2026
5. Date of the expiry of insurance. 27/07/2027
7. Limitations as to use.
Social, domestic and pleasure including commuting. For the carriage of passengers or goods, including hire and reward by prior appointment only (private hire).
`,
  nelsonAllowed: `
NELSON INSURANCE COMPANY LTD
CERTIFICATE OF MOTOR INSURANCE
Certificate Number NEL/DCL/M3/1001
1 Registration Mark of Vehicle VL22TST
2 Policyholder ALEX SAMPLE
3 Effective date of the commencement of insurance December 03 2026
4 Date of expiry of Insurance December 02 2027
6 Limitations as to Use
Use for social, domestic and pleasure purposes and for the carriage of passengers or goods for private hire or public hire as permitted under the conditions of the licence.
Underwriters: Nelson Insurance Company Limited
`,
  nelsonDenied: `
NELSON INSURANCE COMPANY LTD
CERTIFICATE OF MOTOR INSURANCE
Certificate Number NEL/DCL/M3E/1002
Limitations as to Use
Use for social domestic and pleasure purposes only.
This policy does not cover use for hire or reward.
`,
  inshur: `
INSHUR
Certificate of Motor Insurance
Certificate Number/Policy Number: UKR3-P-001144413
1. Description of vehicle(s): VL22TST
2. Name of policyholder: ALEX SAMPLE
3. Effective date of the commencement of insurance 13 May 2026
4. Date of expiry of insurance: 12 May 2027
6. Limitations as to use: Business use for your Occupation as a Private Hire driver including carriage of passengers for hire and reward.
For authorised insurer Wakam UK Limited
`,
  counterpart: `
Driver & Vehicle Licensing Agency
Licence summary
Your check code: AB CD EF GH
Driving licence number SAMPLE903020A99AB
Licence valid from 20 March 2026
Licence valid to 21 August 2035
`,
  grantLetter: `
HERTSMERE BOROUGH COUNCIL
Grant of Private Hire Driver Licence - 6210
Enclosed with this letter is your licence
`,
  dealer: `
Check vehicle tax
Vehicle tax
This vehicle is taxed
Registration mark VL22TST
`,
  badge: `
Licensed London
Private Hire Driver
283940
ALEX SAMPLE
Expiry Date 20/05/2029
`,
  hyphenBadge: `
Licensed London
Private Hire Driver
330112
ALEX-SAMPLE
HOLDER
Expiry Date 07/02/2028
`,
  hertsmereBadge: `
HERTSMERE BOROUGH COUNCIL
Private Hire Driver Licence 6285
Licence Holder: ALEX SAMPLE
Licence Number: 6285
Expiry Date: 20 October 2028
Badge to be worn when working.
`,
  reigateDriver: `
Reigate & Banstead Borough Council
Mr ALEX SAMPLE
23 TEST STREET
Licence No. 26/01425/PHD
LICENCE FOR PRIVATE HIRE DRIVER
This licence will have effect from 27 June 2026 and shall expire on 1 June 2027.
`,
  appScreenshot: `
VANTAGE LANE
Premium Chauffeur Service
Confirm Ride
`,
};

test("classification rejects the Phase 1 wrong-slot uploads", () => {
  assert.equal(documentTypeMismatch("mot_certificate", CALIBRATION.v5cKeeper).mismatch, true);
  assert.equal(documentTypeMismatch("mot_certificate", CALIBRATION.dealer).mismatch, true);
  assert.equal(documentTypeMismatch("pco_licence", "PRIVATE HIRE OPERATOR LICENCE\nOperator licence number OP-1").mismatch, true);
  assert.equal(documentTypeMismatch("phv_licence", CALIBRATION.grantLetter).mismatch, true);
  assert.equal(documentTypeMismatch("phv_licence", CALIBRATION.badge).mismatch, true);
  assert.equal(documentTypeMismatch("pco_licence", CALIBRATION.appScreenshot).mismatch, true);
  assert.equal(classifyDocumentText(CALIBRATION.grantLetter).documentType, "grant_letter");
  assert.equal(classifyDocumentText(CALIBRATION.hertsmereBadge).template, "hertsmere-badge");
  assert.equal(classifyDocumentText(CALIBRATION.reigateDriver).template, "reigate-banstead-driver");
  assert.equal(classifyDocumentText(CALIBRATION.reigatePhv).documentType, "phv_licence");
  assert.equal(
    classifyDocumentText(
      "Permission Letter\nWe AZL Luxe Ltd confirm that we are the owner / registered keeper of the following vehicle\nThis letter confirms permission to use the vehicle for private hire / ride-hailing."
    ).documentType,
    "hire_agreement"
  );
});

test("independent V5C extraction ignores document reference numbers", () => {
  const keeper = parseDocumentText("v5c_logbook", CALIBRATION.v5cKeeper);
  assert.equal(keeper.vehicle_registration?.replace(/\s+/g, ""), "VL22TST");
  assert.equal(keeper.keeper_name, "SAMPLE CARS LTD");
  const vehicle = parseDocumentText("v5c_logbook", CALIBRATION.v5cVehicle);
  assert.equal(vehicle.vehicle_make, "MERCEDES-BENZ");
  assert.equal(vehicle.vehicle_model, "E CLASS");
  assert.equal(vehicle.first_registration_date, "2026-04-30");
  assert.notEqual(vehicle.vehicle_registration, "12345678901");
});

test("independent driver and vehicle licence templates extract labelled fields", () => {
  const tfl = parseDocumentText("pco_licence", CALIBRATION.tflDriver);
  assert.equal(tfl.licence_number, "283940");
  assert.equal(tfl.full_name, "ALEX SAMPLE");
  assert.equal(tfl.expiry_date, "2028-11-25");

  const hertsmere = parseDocumentText("pco_licence", CALIBRATION.hertsmerePaper);
  assert.equal(hertsmere.licence_number, "5527");
  assert.equal(hertsmere.expiry_date, "2028-03-16");

  const castle = parseDocumentText("pco_licence", CALIBRATION.castlePointDriver);
  assert.equal(castle.licence_number, "PHRD287");
  assert.equal(castle.expiry_date, "2027-06-30");

  const phv = parseDocumentText("phv_licence", CALIBRATION.tflPhv);
  assert.equal(phv.licence_number, "500869");
  assert.equal(phv.vehicle_registration?.replace(/\s+/g, ""), "VL22TST");
  assert.equal(phv.expiry_date, "2027-10-06");
  assert.equal(phv.issue_date, "2026-10-07");
  assert.equal(phv.grant_date, null);

  const hertsmerePhv = parseDocumentText("phv_licence", CALIBRATION.hertsmerePhv);
  assert.equal(hertsmerePhv.licence_number, "6509");
  assert.equal(hertsmerePhv.grant_date, "2026-01-05");
  assert.equal(hertsmerePhv.issue_date, null);

  const castlePhv = parseDocumentText("phv_licence", CALIBRATION.castlePointPhv);
  assert.equal(castlePhv.licence_number, "RPH112");
  assert.equal(castlePhv.vehicle_registration, "VL22TST");
  assert.equal(castlePhv.licence_start_date, "2026-12-19");
  assert.equal(castlePhv.grant_date, null);

  const reigate = parseDocumentText("phv_licence", CALIBRATION.reigatePhv);
  assert.equal(reigate.vehicle_registration, "VL22TST");
  assert.equal(reigate.expiry_date, "2027-07-19");

  const surrey = parseDocumentText("phv_licence", CALIBRATION.surreyHeathPhv);
  assert.equal(surrey.licence_number?.replace(/\s+/g, ""), "PHV399");
  assert.equal(surrey.vehicle_registration, "VL22TST");
  assert.equal(surrey.passenger_capacity, "7");
  assert.equal(surrey.expiry_date, "2027-04-14");
  assert.equal(classifyDocumentText(CALIBRATION.surreyHeathPhv).template, "surrey-heath-phv");

  const surreyDriver = parseDocumentText("pco_licence", CALIBRATION.surreyHeathDriver);
  assert.equal(surreyDriver.licence_number?.replace(/\s+/g, ""), "PHD511");
  assert.equal(surreyDriver.full_name, "ALEX SAMPLE");
  assert.equal(surreyDriver.expiry_date, "2027-04-15");
  assert.equal(classifyDocumentText(CALIBRATION.surreyHeathDriver).template, "surrey-heath-driver");

  const badge = parseDocumentText("pco_licence", CALIBRATION.badge);
  assert.equal(badge.licence_number, "283940");
  assert.equal(badge.full_name, "ALEX SAMPLE");
  assert.equal(badge.expiry_date, "2029-05-20");

  const hyphenBadge = parseDocumentText("pco_licence", CALIBRATION.hyphenBadge);
  assert.equal(hyphenBadge.licence_number, "330112");
  assert.equal(hyphenBadge.full_name, "ALEX-SAMPLE HOLDER");
  assert.equal(hyphenBadge.expiry_date, "2028-02-07");

  const hertsmereBadge = parseDocumentText("pco_licence", CALIBRATION.hertsmereBadge);
  assert.equal(hertsmereBadge.licence_number, "6285");
  assert.equal(hertsmereBadge.full_name, "ALEX SAMPLE");
  assert.equal(hertsmereBadge.expiry_date, "2028-10-20");

  const reigateDriver = parseDocumentText("pco_licence", CALIBRATION.reigateDriver);
  assert.equal(reigateDriver.licence_number, "26/01425/PHD");
  assert.equal(reigateDriver.full_name, "ALEX SAMPLE");
  assert.equal(reigateDriver.expiry_date, "2027-06-01");
  assert.equal(normalizeLicenceAuthority("Reigate and Banstead Borough Council"), "Reigate and Banstead");
  assert.equal(normalizeLicenceAuthority("Surrey Heath Borough Council"), "Surrey Heath");
});

test("MOT and insurance templates keep critical identifiers and permitted use", () => {
  const mot = parseDocumentText("mot_certificate", CALIBRATION.mot);
  assert.equal(mot.vehicle_registration?.replace(/\s+/g, ""), "VL22TST");
  assert.equal(mot.mot_test_number, "812454056977");
  assert.equal(mot.test_result, "PASS");
  const stackedMot = parseDocumentText(
    "mot_certificate",
    "MOT test certificate\nRegistration number\n2 Country of registration\nAB12CD0\nGB\nPass\nExpiry date 26.08.2027"
  );
  assert.equal(stackedMot.vehicle_registration, "AB12CDO");
  const reigatePassengers = parseDocumentText(
    "phv_licence",
    "Reigate & Banstead Borough Council\nLICENCE FOR PRIVATE HIRE\nLicence No: 26/02263/PHV\nThe maximum permitted number of passengers is 6 persons."
  );
  assert.equal(reigatePassengers.passenger_capacity, "6");

  const haven = parseDocumentText("insurance_certificate", CALIBRATION.haven);
  assert.equal(haven.hire_and_reward, "yes");
  const nelsonYes = parseDocumentText("insurance_certificate", CALIBRATION.nelsonAllowed);
  assert.equal(nelsonYes.hire_and_reward, "yes");
  const nelsonHeadingMissing = parseDocumentText(
    "insurance_certificate",
    "NELSON INSURANCE COMPANY LTD\nCERTIFICATE OF MOTOR INSURANCE\nUse for social, domestic and pleasure purposes and for the carriage of passengers or goods for private hire or public hire as permitted under the conditions of the licence."
  );
  assert.equal(nelsonHeadingMissing.hire_and_reward, "yes");
  const nelsonNo = evaluateHireAndReward(CALIBRATION.nelsonDenied);
  assert.equal(nelsonNo.value, "no");
  const negatedHire = evaluateHireAndReward(
    "CERTIFICATE OF MOTOR INSURANCE\nLimitations as to Use\nThis policy does not cover use for hire or reward. Hire and reward is excluded."
  );
  assert.equal(negatedHire.value, "no");
  const inshur = parseDocumentText("insurance_certificate", CALIBRATION.inshur);
  assert.equal(inshur.insurance_provider, "INSHUR");
  assert.equal(inshur.hire_and_reward, "yes");
  assert.equal(evaluateHireAndReward("CERTIFICATE OF MOTOR INSURANCE hire and reward").value, null);
});

test("field evidence records status, template version and wrong-document handling", () => {
  const ok = extractDocument({ slotType: "mot_certificate", text: CALIBRATION.mot });
  assert.equal(ok.evidence.mot_test_number?.status, "EXTRACTED");
  assert.equal(ok.evidence.mot_test_number?.templateVersion, "2026-12-28.3c");
  const wrong = extractDocument({ slotType: "mot_certificate", text: CALIBRATION.v5cKeeper });
  assert.equal(wrong.mismatch, true);
  assert.equal(wrong.fields.vehicle_registration, null);
  assert.equal(wrong.evidence.vehicle_registration?.status, "WRONG_DOCUMENT");
  const counterpart = classifyDocumentText(CALIBRATION.counterpart);
  assert.equal(counterpart.documentType, "electronic_counterpart");
});
