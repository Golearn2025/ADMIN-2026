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
    { key: "expiry_date", label: "Expiry date", kind: "date", existingColumn: "expiry_date" },
    { key: "passenger_capacity", label: "Passenger capacity", kind: "text" },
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
    { key: "vehicle_make", label: "Make", kind: "text", section: "vehicle" },
    { key: "vehicle_model", label: "Model", kind: "text", section: "vehicle" },
    { key: "vehicle_colour", label: "Colour", kind: "text", section: "vehicle" },
    { key: "year_of_manufacture", label: "Year of manufacture", kind: "text", section: "vehicle" },
    { key: "fuel_type", label: "Fuel type", kind: "text", section: "vehicle" },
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

export function isOcrSupportedDocumentType(documentType: string): boolean {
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
