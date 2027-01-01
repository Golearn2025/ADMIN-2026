// ============================================================================
// DRIVERS TYPES - STRICT CONTRACT WITH BACKEND
// ============================================================================
// Based on: admin_drivers_list_v4 (SINGLE SOURCE OF TRUTH)
// DO NOT modify without updating corresponding view

/** Matches live `drivers.profile_photo_status` CHECK: pending | approved | rejected. */
export type ProfilePhotoStatus = "pending" | "approved" | "rejected";

export function isProfilePhotoStatus(value: unknown): value is ProfilePhotoStatus {
  return value === "pending" || value === "approved" || value === "rejected";
}

/**
 * Maps a generated `string | null` view/column value onto the Admin CHECK union.
 * Unknown values stay visible as an error; they are never coerced to null.
 */
export function readProfilePhotoStatus(value: unknown): ProfilePhotoStatus | null {
  if (value === null || value === undefined) return null;
  if (isProfilePhotoStatus(value)) return value;
  throw new Error(
    `Unexpected drivers.profile_photo_status ${JSON.stringify(value)}; expected pending, approved, rejected, or null`
  );
}

export type Driver = {
  // Identity
  id: string;
  organization_id: string;
  first_name: string;
  last_name: string;
  full_name?: string; // computed for backward compatibility
  email: string | null;
  phone: string | null;
  profile_photo_url: string | null;
  profile_photo_status?: ProfilePhotoStatus | null;
  profile_photo_reviewed_by?: string | null;
  profile_photo_reviewed_at?: string | null;
  profile_photo_rejection_reason?: string | null;
  created_at: string;
  updated_at: string;

  // Status
  status: string; // pending, approved, suspended, inactive
  status_reason?: string | null; // reason for suspend/inactive
  status_changed_at?: string | null; // when status last changed
  online_status: string;
  is_active: boolean;
  is_approved: boolean;
  is_available: boolean;
  onboarding_status: string;

  // Rating
  rating_average: number | null;
  rating_count: number;

  // Vehicles
  total_vehicles: number;

  // Documents (from view - NO calculations)
  approved_driver_docs: number;
  expired_driver_docs: number;
  approved_vehicle_docs: number;
  expired_vehicle_docs: number;
  driver_required_docs: number;
  vehicle_required_docs: number;
  total_required_docs: number;
  total_approved_docs: number;

  // Backward compatibility fields (computed from v4 data)
  documents_required?: number; // alias for total_required_docs
  documents_completed?: number; // alias for total_approved_docs
  documents_expired?: number; // computed: expired_driver_docs + expired_vehicle_docs
  documents_expiring_soon?: number; // 1 dacă are doc. care expiră în ≤30 zile
  /** Uploaded docs count (pending+approved+rejected), driver + vehicle — not only approved */
  documents_uploaded?: number;
  last_activity_at?: string | null;
  member_since?: string; // alias for created_at

  // Compliance (from view - NO derivation)
  compliance_status: "ok" | "missing" | "no_vehicle" | "expired";
  can_receive_jobs: boolean;

  // List-only operational fields, loaded in batch with the page
  vehicle_make?: string | null;
  vehicle_model?: string | null;
  vehicle_year?: number | null;
  vehicle_color?: string | null;
  vehicle_registration?: string | null;
  extra_vehicle_count?: number;
  has_vehicle?: boolean;
  driver_authority?: string | null;
  vehicle_authority?: string | null;
  licensing_authority?: string | null;
  licence_number?: string | null;
  documents_uploaded_count?: number;
  documents_approved_count?: number;
  documents_missing_count?: number;
  documents_optional_missing_count?: number;
  documents_expired_count?: number;
  documents_pending_count?: number;
  documents_rejected_count?: number;
  documents_expiring_count?: number;
  documents_exempt_count?: number;
  documents_driver_uploaded?: number;
  documents_vehicle_uploaded?: number;
  documents_photo_uploaded?: number;
  documents_photo_valid?: number;
  documents_photo_required?: number;
  documents_mandatory_applicable?: number;
  documents_mandatory_valid?: number;
  documents_total_positions?: number;
  documents_summary_label?: string;
  documents_missing_labels?: string[];
  documents_optional_missing_labels?: string[];
  documents_expired_labels?: string[];
  documents_next_expiry?: string | null;
  documents_ocr_issue_count?: number;
  eligibility_label?: string;
  eligibility_reasons?: string[];
  fleet_currently_compliant?: boolean;
  fleet_activation_ready?: boolean;
  fleet_identity_reviewed?: boolean;
  fleet_officially_verified?: boolean;
  fleet_documents_approved?: boolean;
  fleet_next_action?: string;
  fleet_restriction_reasons?: string[];
  fleet_job_eligibility?: "Ready" | "Restricted" | "Not Eligible";
  fleet_compliance_status?: "Compliant" | "Needs Review" | "Non-Compliant";
  fleet_account_status?: "Incomplete" | "Pending Review" | "Approved / Active" | "Suspended" | "Inactive";
  fleet_lifecycle?: "active_ready" | "active_not_ready" | "pending_approval" | "incomplete" | "inactive" | "suspended";
  fleet_needs_attention?: boolean;
  fleet_needs_attention_reasons?: string[];
  fleet_remaining_blockers?: number;
  fleet_assessment_accepted?: boolean;
  completed_jobs?: number | null;
  last_online_at?: string | null;
  last_device_login_at?: string | null;
  location_updated_at?: string | null;
  organization_name?: string | null;
  earnings_available?: boolean;
  earnings_pence?: number | null;
  earnings_trip_count?: number | null;
  vehicle_class?: string | null;
  vehicle_model_id?: string | null;
  vehicle_model_label?: string | null;
  vehicle_is_electric?: boolean;
  driver_code?: string | null;
  chauffeur_level?: string | null;
  mot_exempt?: boolean;
  mot_operator_due?: string | null;
  mot_certificate_expiry?: string | null;

  // Optional PHV operator licence (driver may also be an operator)
  operator_licence_authority?: string | null;
  operator_licence_number?: string | null;
  operator_licence_expiry?: string | null;
  operator_licence_holder_name?: string | null;
  operator_licence_operating_address?: string | null;
  operator_licence_issue_date?: string | null;
};

export type DriverDocument = {
  id: string;
  driver_id: string;
  document_type: string;
  document_category: "driver" | "vehicle";
  status: "pending" | "approved" | "rejected" | "expired";
  expiry_date: string | null;
  created_at: string;
  uploaded_at?: string;
  reviewed_at: string | null;
  reviewed_by: string | null;
  reviewed_by_name?: string | null;
  reviewed_by_email?: string | null;
  reviewed_by_role?: string | null;
  rejection_reason: string | null;
  file_url: string | null;
  file_name: string | null;
  issuing_authority?: string | null;
  licence_number?: string | null;
};

export type VehicleDocument = {
  id: string;
  vehicle_id: string;
  document_type: string;
  status: "pending" | "approved" | "rejected" | "expired" | "missing";
  expiry_date: string | null;
  created_at: string;
  uploaded_at?: string;
  reviewed_at: string | null;
  reviewed_by: string | null;
  reviewed_by_name?: string | null;
  reviewed_by_email?: string | null;
  reviewed_by_role?: string | null;
  rejection_reason: string | null;
  file_url: string | null;
  file_name: string | null;
  issuing_authority?: string | null;
  licence_number?: string | null;
};

export type DocumentStatusLog = {
  id: string;
  organization_id: string;
  document_id: string;
  entity_type: "driver_document" | "vehicle_document";
  old_status: string;
  new_status: string;
  changed_by: string | null;
  reason: string | null;
  created_at: string;
};

export type DriverWithDocuments = Driver & {
  driver_documents: DriverDocument[];
  vehicle_documents: VehicleDocument[];
};

// UI State types
export type DriverFilter = {
  search: string;
  compliance_status: string[];
  onboarding_status: string[];
  is_approved: boolean | null;
};

export type DocumentAction = "approve" | "reject";

export type DocumentUpdatePayload = {
  id: string;
  status: "approved" | "rejected";
  reviewed_by: string;
  rejection_reason?: string;
};
