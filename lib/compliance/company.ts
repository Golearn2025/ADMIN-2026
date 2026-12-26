export const COMPANY_LEGAL_NAME = "Vantage Lane Ltd";
export const TFL_OPERATOR_LICENCE = "12165";
export const LICENSED_VEHICLE_CAPACITY = 10;
export const REPORT_TIMEZONE = "Europe/London";

export const OPERATOR_CHECKLIST = [
  { key: "operator_identity", title: "Operator identity" },
  { key: "operator_licence", title: "Operator licence" },
  { key: "trading_names", title: "Licensed trading names" },
  { key: "operating_centre", title: "Operating centre" },
  { key: "planning_permission", title: "Planning permission" },
  { key: "health_and_safety", title: "Health and safety" },
  { key: "employer_liability", title: "Employer liability insurance" },
  { key: "public_liability", title: "Public liability insurance" },
  { key: "complaints_procedure", title: "Complaints procedure and records" },
  { key: "lost_property_procedure", title: "Lost property procedure and records" },
  { key: "booking_records", title: "Booking records" },
  { key: "accountant_vat", title: "Accountant / VAT documentation" },
  { key: "certificate_incorporation", title: "Certificate of incorporation" },
  { key: "voice_contact", title: "Voice contact facilities" },
  { key: "staff_dbs", title: "Staff and DBS records" },
  { key: "ex_offenders", title: "Policy on employing ex-offenders" },
  { key: "accessibility", title: "Accessibility and equality requirements" },
  { key: "weekly_tfl_reporting", title: "Weekly TfL reporting" },
] as const;
