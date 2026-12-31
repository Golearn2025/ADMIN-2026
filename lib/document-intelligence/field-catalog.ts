import type { FieldDefinition, StructuredDocumentType } from "./types";
import { STRUCTURED_DOCUMENT_TYPES } from "./types";

export const FIELD_CATALOG: Record<StructuredDocumentType, FieldDefinition[]> = {
  pco_licence: [
    { key: "licence_number", label: "Licence number", kind: "text", existingColumn: "licence_number" },
    { key: "issuing_authority", label: "Issuing authority", kind: "authority", existingColumn: "issuing_authority" },
    { key: "full_name", label: "Full name", kind: "text" },
    { key: "forenames", label: "Forenames", kind: "text" },
    { key: "surname", label: "Surname", kind: "text" },
    { key: "address", label: "Address", kind: "text" },
    { key: "issue_date", label: "Issue date", kind: "date" },
    { key: "expiry_date", label: "Expiry date", kind: "date", existingColumn: "expiry_date" },
  ],
  driving_licence: [
    { key: "licence_number", label: "Driving licence number", kind: "text", existingColumn: "licence_number" },
    { key: "forenames", label: "Forenames", kind: "text" },
    { key: "surname", label: "Surname", kind: "text" },
    { key: "date_of_birth", label: "Date of birth", kind: "date" },
    { key: "address", label: "Address", kind: "text" },
    { key: "postcode", label: "Postcode", kind: "text" },
    { key: "issue_date", label: "Issue date", kind: "date" },
    { key: "expiry_date", label: "Expiry date", kind: "date", existingColumn: "expiry_date" },
    { key: "issuing_authority", label: "Issuing authority", kind: "authority" },
    { key: "categories", label: "Categories", kind: "text" },
  ],
  phv_licence: [
    { key: "licence_number", label: "Vehicle licence number", kind: "text", existingColumn: "licence_number" },
    { key: "issuing_authority", label: "Issuing authority", kind: "authority", existingColumn: "issuing_authority" },
    { key: "vehicle_registration", label: "Vehicle registration mark", kind: "text" },
    { key: "vehicle_make", label: "Make", kind: "text" },
    { key: "vehicle_model", label: "Model", kind: "text" },
    { key: "vehicle_colour", label: "Colour", kind: "text" },
    { key: "issue_date", label: "Issue date", kind: "date" },
    { key: "licence_start_date", label: "Licence start date", kind: "date" },
    { key: "grant_date", label: "Grant date", kind: "date" },
    { key: "expiry_date", label: "Expiry date", kind: "date", existingColumn: "expiry_date" },
    { key: "passenger_capacity", label: "Licensed passenger capacity", kind: "text" },
    { key: "restrictions", label: "Restrictions", kind: "text" },
  ],
  insurance_certificate: [
    { key: "policy_number", label: "Certificate number", kind: "text" },
    { key: "certificate_number", label: "Policy or certificate reference", kind: "text" },
    { key: "insurance_provider", label: "Insurance provider", kind: "text" },
    { key: "insurer", label: "Insurer", kind: "text" },
    { key: "underwriter", label: "Underwriter", kind: "text" },
    { key: "broker", label: "Broker", kind: "text" },
    { key: "policyholder", label: "Policyholder", kind: "text" },
    { key: "covered_driver_names", label: "Covered driver names", kind: "text" },
    { key: "covered_vehicle_registrations", label: "Covered vehicle registrations", kind: "text" },
    { key: "permitted_use", label: "Permitted use", kind: "text" },
    { key: "hire_and_reward", label: "Hire and Reward coverage", kind: "boolean" },
    { key: "restrictions", label: "Restrictions", kind: "text" },
    { key: "exclusions", label: "Exclusions", kind: "text" },
    { key: "policy_start_date", label: "Policy start date", kind: "date" },
    { key: "expiry_date", label: "Policy expiry date", kind: "date", existingColumn: "expiry_date" },
    { key: "schedule_reference", label: "Supporting schedule reference", kind: "text" },
  ],
  mot_certificate: [
    { key: "vehicle_registration", label: "Vehicle registration mark", kind: "text" },
    { key: "mot_test_number", label: "MOT test number", kind: "text" },
    { key: "test_date", label: "Test date", kind: "date" },
    { key: "expiry_date", label: "Expiry date", kind: "date", existingColumn: "expiry_date" },
    { key: "test_result", label: "Test result", kind: "text" },
    { key: "mileage", label: "Mileage", kind: "text" },
  ],
  v5c_logbook: [
    { key: "vehicle_registration", label: "Vehicle registration mark", kind: "text", section: "vehicle" },
    { key: "first_registration_date", label: "Date of first registration", kind: "date", section: "vehicle" },
    { key: "first_registration_uk_date", label: "Date of first registration in the UK", kind: "date", section: "vehicle" },
    { key: "vehicle_make", label: "Make", kind: "text", section: "vehicle" },
    { key: "vehicle_model", label: "Model", kind: "text", section: "vehicle" },
    { key: "vehicle_variant", label: "Variant", kind: "text", section: "vehicle" },
    { key: "vehicle_colour", label: "Colour", kind: "text", section: "vehicle" },
    { key: "year_of_manufacture", label: "Year of manufacture", kind: "text", section: "vehicle" },
    { key: "fuel_type", label: "Fuel type", kind: "text", section: "vehicle" },
    { key: "vin", label: "VIN", kind: "text", section: "vehicle" },
    { key: "keeper_name", label: "Registered keeper name", kind: "text", section: "owner" },
    { key: "keeper_address", label: "Registered keeper address", kind: "text", section: "owner" },
  ],
  operator_licence: [
    { key: "licence_number", label: "Operator licence number", kind: "text" },
    { key: "issuing_authority", label: "Issuing authority", kind: "authority" },
    { key: "holder_name", label: "Company or licence holder name", kind: "text" },
    { key: "operating_address", label: "Operating address", kind: "text" },
    { key: "issue_date", label: "Issue date", kind: "date" },
    { key: "expiry_date", label: "Expiry date", kind: "date" },
  ],
  proof_of_identity: [
    { key: "identity_document_type", label: "Document type", kind: "text" },
    { key: "full_name", label: "Holder name", kind: "text" },
    { key: "date_of_birth", label: "Date of birth", kind: "date" },
    { key: "expiry_date", label: "Validity / expiry", kind: "date" },
    { key: "nationality", label: "Nationality", kind: "text" },
  ],
  proof_of_address: [
    { key: "address_document_type", label: "Document type", kind: "text" },
    { key: "full_name", label: "Holder name", kind: "text" },
    { key: "address", label: "Address", kind: "text" },
    { key: "postcode", label: "Postcode", kind: "text" },
    { key: "document_date", label: "Document date", kind: "date" },
  ],
  bank_statement: [
    { key: "account_holder", label: "Account holder", kind: "text" },
    { key: "account_identifier", label: "Account identifier", kind: "text" },
    { key: "evidence_date", label: "Evidence date", kind: "date" },
    { key: "ownership_confirmed", label: "Account ownership confirmation", kind: "boolean" },
  ],
  electronic_counterpart: [
    { key: "licence_number", label: "Licence number", kind: "text" },
    { key: "driver_name", label: "Driver name", kind: "text" },
    { key: "check_code", label: "Check code", kind: "text" },
    { key: "issue_number", label: "Issue number", kind: "text" },
    { key: "valid_from", label: "Valid from", kind: "date" },
    { key: "valid_to", label: "Valid to", kind: "date" },
    { key: "penalty_points", label: "Penalty points", kind: "text" },
    { key: "endorsements", label: "Endorsements", kind: "text" },
  ],
  hire_agreement: [
    { key: "rental_company", label: "Rental company", kind: "text" },
    { key: "hirer_name", label: "Hirer name", kind: "text" },
    { key: "vehicle_registration", label: "Vehicle registration", kind: "text" },
    { key: "agreement_reference", label: "Agreement reference", kind: "text" },
    { key: "start_date", label: "Start date", kind: "date" },
    { key: "end_date", label: "End date", kind: "date" },
    { key: "ongoing_agreement", label: "Ongoing agreement", kind: "boolean" },
    { key: "permitted_use", label: "Permitted use", kind: "text" },
  ],
};

export function isStructuredDocumentType(
  value: string
): value is StructuredDocumentType {
  return (STRUCTURED_DOCUMENT_TYPES as readonly string[]).includes(value);
}

export function fieldsForDocumentType(documentType: string): FieldDefinition[] {
  if (!isStructuredDocumentType(documentType)) return [];
  return FIELD_CATALOG[documentType];
}

const OCR_SUPPORTED_DOCUMENT_TYPES = [
  "pco_licence",
  "driving_licence",
  "phv_licence",
  "insurance_certificate",
  "mot_certificate",
  "v5c_logbook",
  "operator_licence",
] as const;

export function isOcrSupportedDocumentType(documentType: string): boolean {
  return (OCR_SUPPORTED_DOCUMENT_TYPES as readonly string[]).includes(documentType);
}

export function isOcrRunnableDocumentType(documentType: string): boolean {
  return isStructuredDocumentType(documentType);
}

export function emptyFieldsForType(documentType: string): Record<string, string | null> {
  const fields: Record<string, string | null> = {};
  for (const field of fieldsForDocumentType(documentType)) {
    fields[field.key] = null;
  }
  return fields;
}

export function omitMotTestNumber<T extends Record<string, unknown>>(fields: T): T {
  return fields;
}
