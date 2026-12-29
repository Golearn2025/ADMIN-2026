import type { DocumentComplianceRecord, FieldComparison } from "./types";

export type SupportingEvidenceReview = {
  kind:
    | "identity_alternative_driving_licence"
    | "address_photocard_review"
    | "address_insufficient_evidence"
    | "optional_photocard_counterpart"
    | "optional_v5c_hire_supporting"
    | "optional_supporting_document";
  autoAccept: false;
  autoReject: false;
  autoApprove: false;
  requestReplacement: false;
  evidenceSource: string;
  verificationState: string;
  reason: string;
};

function fieldValue(fields: FieldComparison[] | undefined, key: string) {
  const field = fields?.find((item) => item.key === key);
  return field?.operational || field?.confirmed || field?.declared || field?.extracted || null;
}

function looksLikePhotocard(classifiedAs?: string | null, documentTypeValue?: string | null) {
  const haystack = `${classifiedAs || ""} ${documentTypeValue || ""}`.toLowerCase();
  return /driving[_ ]licence|photocard|uk photocard/.test(haystack);
}

function looksLikeV5c(classifiedAs?: string | null, documentTypeValue?: string | null) {
  const haystack = `${classifiedAs || ""} ${documentTypeValue || ""}`.toLowerCase();
  return /v5c|logbook|registration certificate/.test(haystack);
}

export function drivingLicenceCanSatisfyIdentity(drivingLicence?: Pick<DocumentComplianceRecord, "fileUrl" | "documentType" | "status"> | null) {
  return Boolean(drivingLicence?.fileUrl && drivingLicence.documentType === "driving_licence");
}

export function reviewProofOfAddressEvidence(input: {
  record: Pick<DocumentComplianceRecord, "fileUrl" | "classifiedAs" | "classificationMismatch" | "fields" | "status">;
}): SupportingEvidenceReview | null {
  if (!input.record.fileUrl) return null;
  const documentTypeValue = fieldValue(input.record.fields, "address_document_type");
  const photocard = looksLikePhotocard(input.record.classifiedAs, documentTypeValue);
  const name = fieldValue(input.record.fields, "full_name");
  const address = fieldValue(input.record.fields, "address");
  const postcode = fieldValue(input.record.fields, "postcode");
  const hasAddressEvidence = Boolean(name && address && postcode);

  if (hasAddressEvidence) {
    return {
      kind: photocard ? "address_photocard_review" : "address_insufficient_evidence",
      autoAccept: false,
      autoReject: false,
      autoApprove: false,
      requestReplacement: false,
      evidenceSource: photocard ? "UK photocard uploaded in Proof of Address" : "Proof of Address file",
      verificationState: input.record.status === "approved" ? "Document approved; address fields present" : "Address fields present, not automatically accepted",
      reason: photocard
        ? "A photocard is not accepted or rejected solely because it is a photocard. Name, address and postcode are present and still require administrator review. Master Business Rules do not define a separate recency window for address evidence."
        : "Address evidence includes name, address and postcode. Administrator confirmation is still required.",
    };
  }

  if (photocard || input.record.classificationMismatch) {
    return {
      kind: "address_photocard_review",
      autoAccept: false,
      autoReject: false,
      autoApprove: false,
      requestReplacement: false,
      evidenceSource: "File classified as a driving licence photocard in the Proof of Address slot",
      verificationState: "Unconfirmed address evidence",
      reason:
        "The uploaded file appears to be a driving licence photocard. It is not accepted or rejected solely because it is a photocard. Proof of Address still requires holder name, address and postcode. Missing OCR is not proof that the original document lacks those details. Replacement is not requested automatically. Master Business Rules do not define a recency window for address documents.",
    };
  }

  return {
    kind: "address_insufficient_evidence",
    autoAccept: false,
    autoReject: false,
    autoApprove: false,
    requestReplacement: false,
    evidenceSource: "Proof of Address file",
    verificationState: "Unconfirmed address evidence",
    reason:
      "Proof of Address requires holder name, address and postcode. Missing OCR is not proof that the original document lacks those details. Replacement is not requested automatically.",
  };
}

export function reviewOptionalSupportingEvidence(input: {
  record: Pick<DocumentComplianceRecord, "documentType" | "fileUrl" | "classifiedAs" | "fields">;
}): SupportingEvidenceReview | null {
  if (!input.record.fileUrl) return null;
  if (input.record.documentType === "electronic_counterpart") {
    const photocard = looksLikePhotocard(
      input.record.classifiedAs,
      fieldValue(input.record.fields, "licence_number") ? null : input.record.classifiedAs
    ) || (!fieldValue(input.record.fields, "check_code") && looksLikePhotocard(input.record.classifiedAs, null));
    return {
      kind: photocard || input.record.classifiedAs === "driving_licence" ? "optional_photocard_counterpart" : "optional_supporting_document",
      autoAccept: false,
      autoReject: false,
      autoApprove: false,
      requestReplacement: false,
      evidenceSource:
        photocard || input.record.classifiedAs === "driving_licence"
          ? "Photocard reverse uploaded in the optional Electronic Counterpart slot"
          : "Optional Electronic Counterpart file",
      verificationState: "Supporting evidence, not official DVLA verification",
      reason:
        "Electronic Counterpart is optional. A photocard reverse in this slot is supporting evidence, not official DVLA verification. Missing counterpart fields are not mandatory operational failures.",
    };
  }
  if (input.record.documentType === "hire_agreement") {
    const v5c = looksLikeV5c(input.record.classifiedAs, fieldValue(input.record.fields, "rental_company"));
    return {
      kind: v5c || input.record.classifiedAs === "v5c_logbook" ? "optional_v5c_hire_supporting" : "optional_supporting_document",
      autoAccept: false,
      autoReject: false,
      autoApprove: false,
      requestReplacement: false,
      evidenceSource:
        v5c || input.record.classifiedAs === "v5c_logbook"
          ? "V5C uploaded in the optional Hire Agreement slot"
          : "Optional Hire Agreement file",
      verificationState: "Supporting vehicle evidence, not a verified rental agreement",
      reason:
        "Hire Agreement is optional. A V5C in this slot is supporting vehicle evidence, not a verified rental agreement. Missing contract fields are not mandatory operational failures. Lawful vehicle authorization remains an independent requirement where applicable.",
    };
  }
  return null;
}

export function identityAlternativeEvidenceReview(input: {
  identity: Pick<DocumentComplianceRecord, "fileUrl" | "status" | "adminConfirmed">;
  drivingLicence?: Pick<DocumentComplianceRecord, "fileUrl" | "documentType" | "status" | "adminConfirmed"> | null;
}): SupportingEvidenceReview | null {
  if (!drivingLicenceCanSatisfyIdentity(input.drivingLicence)) return null;
  return {
    kind: "identity_alternative_driving_licence",
    autoAccept: false,
    autoReject: false,
    autoApprove: false,
    requestReplacement: false,
    evidenceSource: input.identity.fileUrl
      ? "Proof of Identity file plus UK photocard driving licence"
      : "UK photocard driving licence",
    verificationState: input.drivingLicence?.adminConfirmed
      ? "Driving licence administrator-confirmed; identity is not auto-approved"
      : "Driving licence present; identity is not auto-approved",
    reason:
      "An eligible UK photocard driving licence may satisfy proof of identity. A duplicate upload is not required. Identity is not automatically approved solely because a photocard exists. Existing identity files are kept.",
  };
}
