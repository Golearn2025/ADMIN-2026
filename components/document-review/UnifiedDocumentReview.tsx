"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DocumentPreview } from "@/components/document-intelligence/DocumentPreview";
import { UkDateField } from "@/components/documents/UkDateField";
import { DocumentStatusBadge } from "@/components/documents/DocumentStatusBadge";
import { WhatsAppMessageModal, type WhatsAppIssue } from "./WhatsAppMessageModal";
import { fieldsForDocumentType } from "@/lib/document-intelligence/field-catalog";
import { isStructuredDocumentType } from "@/lib/document-intelligence/field-catalog";
import { fieldReviewState, sourceLabel } from "@/lib/document-intelligence/field-review-state";
import { isRequiredPhotographType, standardForDocumentType } from "@/lib/document-intelligence/document-standards";
import { fieldRequirement, resolveDocumentStatusDimensions } from "@/lib/document-intelligence/document-status-dimensions";
import { reviewVisibleFields } from "@/lib/document-intelligence/pco-name-fields";
import type { DocumentComplianceRecord, FieldComparison } from "@/lib/document-intelligence/types";
import { LICENCE_AUTHORITIES } from "@/lib/features/drivers/licence-authorities";
import { documentLabel, documentHasExpiry } from "@/lib/features/documents/document-display";
import { formatUkDate, looksLikeIsoDate, parseUkDateInput } from "@/lib/utils/uk-date";
import { formatMotOperatorDeadline, motOperatorDeadlineReason, motRequiredAction } from "@/lib/compliance/mot-display";
import { motReviewStatusLabel } from "@/lib/eligibility/compliance-layers";

const REGISTRATION_KEYS = new Set(["vehicle_registration", "covered_vehicle_registrations"]);

function fieldKind(documentType: string, key: string) {
  return fieldsForDocumentType(documentType).find((field) => field.key === key)?.kind || "text";
}

function fieldLabel(documentType: string, field: FieldComparison) {
  if (documentType === "mot_certificate" && field.key === "expiry_date") return "Certificate expiry";
  return field.label;
}

function toStoredValue(documentType: string, key: string, value: string) {
  const kind = fieldKind(documentType, key);
  if (kind === "date") return parseUkDateInput(value) || (looksLikeIsoDate(value) ? value.slice(0, 10) : "");
  if (REGISTRATION_KEYS.has(key)) return value.toUpperCase();
  return value;
}

function displayInput(value: string) {
  return looksLikeIsoDate(value) ? formatUkDate(value, "") : value;
}

function motPassConfirmed(record: DocumentComplianceRecord) {
  const resultField = record.fields.find((field) => field.key === "test_result");
  const result = String(resultField?.confirmed || resultField?.operational || "").trim().toUpperCase();
  return resultField?.confirmedByAdmin === true && (result === "PASS" || result === "PASSED");
}

function documentReviewStatus(record: DocumentComplianceRecord) {
  if (record.documentType !== "mot_certificate") return record.status;
  const label = motReviewStatusLabel({
    exempt: record.motDue?.exempt,
    fileUrl: record.fileUrl,
    classificationMismatch: record.classificationMismatch,
    status: record.status,
    testResultConfirmed: motPassConfirmed(record),
    testResult: record.fields.find((field) => field.key === "test_result")?.confirmed || record.fields.find((field) => field.key === "test_result")?.operational,
  });
  if (label === "Needs Review") return "needs_review";
  if (label === "Failed") return "rejected";
  if (label === "Valid") return "approved";
  if (label === "Expired") return "expired";
  if (label === "Missing") return "missing";
  return record.status;
}

function needsReviewRecord(record: DocumentComplianceRecord) {
  if (!record.documentId && record.documentType !== "profile_photo") return false;
  if (record.documentType === "mot_certificate" && documentReviewStatus(record) === "needs_review") return true;
  const status = record.status || "";
  return status !== "approved";
}

function motOperatorOverdue(record: DocumentComplianceRecord) {
  if (record.documentType !== "mot_certificate" || !record.motDue || record.motDue.exempt) return false;
  const due = record.motDue.operatorDue;
  if (!due) return false;
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  return due < today;
}

function fleetProblemMatchesDocument(problem: string | null, documentType: string) {
  const text = String(problem || "").toLowerCase();
  if (!text) return false;
  if (documentType === "mot_certificate") return text.includes("mot");
  if (documentType === "v5c_logbook") {
    return text.includes("v5c") || text.includes("cannot be calculated") || (text.includes("first registration") && !text.includes("mot"));
  }
  if (documentType === "driving_licence") return text.includes("driving licence") || text.includes("official driving");
  if (documentType === "pco_licence") return text.includes("pco");
  if (documentType === "insurance_certificate") return text.includes("insurance");
  if (documentType === "phv_licence") return text.includes("phv");
  if (documentType === "bank_statement") return text.includes("bank");
  if (documentType.includes("photo")) return text.includes("photo");
  return false;
}

function documentReviewProblem(record: DocumentComplianceRecord, fleetProblem?: string | null) {
  if (fleetProblemMatchesDocument(fleetProblem || null, record.documentType) && fleetProblem) return fleetProblem;
  if (record.classificationMismatch) return "Wrong document uploaded.";
  if (motOperatorOverdue(record)) {
    const due = record.motDue?.operatorDue;
    return `MOT is overdue under the operator rule since ${due ? due.split("-").reverse().join("/") : "the operator due date"}.`;
  }
  return record.statusDimensions?.listDataCheck || record.autoReviewReason || "Review the compared values.";
}

function documentReviewBlocksJobs(record: DocumentComplianceRecord, fleetProblem?: string | null, fleetJobEligibility?: string | null) {
  if (record.documentType === "profile_photo" || record.documentType.includes("photo")) return false;
  if (
    record.documentType === "electronic_counterpart" ||
    record.documentType === "hire_agreement" ||
    record.documentType === "operator_licence"
  ) {
    return false;
  }
  if (fleetJobEligibility && fleetJobEligibility !== "Ready") {
    return true;
  }
  if (fleetProblemMatchesDocument(fleetProblem || null, record.documentType) && fleetJobEligibility && fleetJobEligibility !== "Ready") {
    return true;
  }
  if (record.documentType === "mot_certificate" && (record.motDue?.needsRuleReview || record.motDue?.needsDateCheck)) {
    return true;
  }
  if (record.documentType === "mot_certificate" && record.motDue?.exempt) return false;
  if (record.classificationMismatch) return true;
  if (motOperatorOverdue(record)) return true;
  if (record.status === "expired" || record.status === "rejected" || record.status === "missing") return true;
  const label = String(record.statusDimensions?.operationalCompliance.label || "").toLowerCase();
  return label.includes("expired") || label.includes("overdue") || label.includes("not provided") || label.includes("rejected");
}

export function UnifiedDocumentReview({
  driverId,
  driverName,
  driverCode,
  vehicleRegistration,
  phone,
  record,
  highlightedField,
  queue,
  onClose,
  onApprovedNext,
  onNavigate,
  onDownload,
  onReplace,
  onHistory,
  onSaved,
  onSaveAndNextDriver,
  fleetProblem: fleetProblemProp,
  fleetJobEligibility: fleetJobEligibilityProp,
  blocksJobs,
  remainingBlockers,
  remainingOperationalBlockers,
  remainingAdministrativeActions,
}: {
  driverId: string;
  driverName: string | null;
  driverCode?: string | null;
  vehicleRegistration?: string | null;
  phone?: string | null;
  record: DocumentComplianceRecord;
  highlightedField?: string | null;
  queue: DocumentComplianceRecord[];
  onClose: () => void;
  onApprovedNext?: (next: DocumentComplianceRecord | null) => void;
  onNavigate?: (next: DocumentComplianceRecord) => void;
  onDownload?: () => void;
  onReplace?: () => void;
  onHistory?: () => void;
  onSaved?: () => void;
  onSaveAndNextDriver?: () => void;
  fleetProblem?: string | null;
  fleetJobEligibility?: string | null;
  blocksJobs?: boolean | null;
  remainingBlockers?: string[];
  remainingOperationalBlockers?: number | null;
  remainingAdministrativeActions?: number | null;
}) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [issuesOnly, setIssuesOnly] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [confirmKeys, setConfirmKeys] = useState<Record<string, boolean>>({});
  const [localNote, setLocalNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [whatsappOpen, setWhatsappOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const fleetProblem = fleetProblemProp || null;
  const fleetJobEligibility = fleetJobEligibilityProp || null;

  const structured = isStructuredDocumentType(record.documentType);
  const dimensions = record.statusDimensions || resolveDocumentStatusDimensions({
    documentType: record.documentType,
    status: record.status,
    fileUrl: record.fileUrl,
    expiryDate: record.declaredExpiry,
    fields: record.fields,
    extractedAt: record.extractedAt,
    classificationMismatch: record.classificationMismatch,
    classifiedAs: record.classifiedAs,
    adminConfirmed: record.adminConfirmed,
    officialStatus: record.officialStatus,
    motDue: record.motDue,
  });
  const index = queue.findIndex(
    (item) =>
      item.documentType === record.documentType &&
      item.documentId === record.documentId &&
      item.vehicleId === record.vehicleId
  );

  useEffect(() => {
    const next: Record<string, string> = {};
    const nextConfirm: Record<string, boolean> = {};
    for (const field of record.fields) {
      next[field.key] = field.confirmed || field.operational || field.declared || "";
      nextConfirm[field.key] = Boolean(field.confirmedByAdmin && field.confirmed);
    }
    setValues(next);
    setConfirmKeys(nextConfirm);
    setExpanded(highlightedField ? { [highlightedField]: true } : {});
    setDirty(false);
    setError(null);
    setLocalNote(null);
    setRejectOpen(false);
    setRejectReason("");
    const hasIssue = record.fields.some((field) => {
      const state = field.reviewState || fieldReviewState(field, { notApplicable: field.notApplicable });
      return state === "MISMATCH" || state === "MISSING" || state === "NEEDS_REVIEW" || Boolean(field.conflict);
    });
    setIssuesOnly(Boolean(highlightedField) || hasIssue);
    setMenuOpen(false);
  }, [record, highlightedField]);

  const visibleFields = useMemo(() => {
    const reviewFields = reviewVisibleFields(record.fields);
    if (!issuesOnly) return reviewFields;
    return reviewFields.filter((field) => {
      const state = field.reviewState || fieldReviewState(field, { notApplicable: field.notApplicable });
      return state === "MISMATCH" || state === "MISSING" || state === "NEEDS_REVIEW" || state === "UNCONFIRMED";
    });
  }, [issuesOnly, record.fields]);

  const whatsappIssues: WhatsAppIssue[] = [];
  if (!record.fileUrl) {
    whatsappIssues.push({
      key: "missing",
      label: `${documentLabel(record.documentType)} is missing`,
      kind: "missing",
    });
  }
  if (record.status === "rejected") {
    whatsappIssues.push({
      key: "replacement",
      label: `${documentLabel(record.documentType)} needs a replacement`,
      kind: "replacement",
    });
  }
  if (record.classificationMismatch) {
    whatsappIssues.push({
      key: "incorrect",
      label: `${documentLabel(record.documentType)} appears to be the wrong document`,
      kind: "incorrect",
    });
  }

  const authorityOptions =
    record.documentType === "driving_licence" ? ["DVLA", "Other"] : [...LICENCE_AUTHORITIES];

  async function saveChanges() {
    if (!structured) return true;
    setBusy(true);
    setError(null);
    try {
      const fields: Record<string, string> = {};
      for (const field of record.fields) {
        if (!confirmKeys[field.key]) continue;
        const stored = toStoredValue(record.documentType, field.key, values[field.key] || "");
        if (fieldKind(record.documentType, field.key) === "date" && (values[field.key] || "").trim() && !stored) {
          throw new Error(`${fieldLabel(record.documentType, field)} must be DD/MM/YYYY`);
        }
        fields[field.key] = stored;
      }
      if (Object.keys(fields).length === 0) {
        throw new Error("Select the fields to confirm or correct. Uncertain fields stay unconfirmed.");
      }
      const response = await fetch(`/api/admin/drivers/${driverId}/document-compliance/fields`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entityType: record.entityType,
          documentId: record.documentId,
          documentType: record.documentType,
          fields,
          partial: true,
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Save failed");
      setDirty(false);
      onSaved?.();
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
      return false;
    } finally {
      setBusy(false);
    }
  }

  function confirmProposedFieldsAfterOriginal() {
    const nextValues = { ...values };
    const nextConfirm = { ...confirmKeys };
    for (const field of record.fields) {
      if (field.confirmedByAdmin && field.confirmed) continue;
      if (!field.extracted && !field.proposal) continue;
      if (field.conflict || field.matchStatus === "mismatch") continue;
      nextValues[field.key] = field.extracted || field.proposal || nextValues[field.key] || "";
      nextConfirm[field.key] = true;
    }
    setValues(nextValues);
    setConfirmKeys(nextConfirm);
    setDirty(true);
  }

  function nextReview(afterApprove: boolean) {
    const start = index < 0 ? 0 : index + 1;
    const ordered = [...queue.slice(start), ...queue.slice(0, Math.max(index, 0))];
    return (
      ordered.find((item) => {
        if (item.documentId === record.documentId && item.documentType === record.documentType) return false;
        if (afterApprove) return needsReviewRecord(item);
        return true;
      }) || null
    );
  }

  async function approveAndNext() {
    setBusy(true);
    setError(null);
    try {
      if (dirty) {
        const saved = await saveChanges();
        if (!saved) return;
      }
      if (record.documentType === "profile_photo") {
        const response = await fetch(`/api/admin/drivers/${driverId}/profile-photo/approve`, { method: "POST" });
        if (!response.ok) throw new Error("Approve failed");
      } else if (record.documentId) {
        const path =
          record.entityType === "vehicle_document"
            ? `/api/admin/drivers/documents/vehicle/${record.documentId}/approve`
            : `/api/admin/drivers/documents/driver/${record.documentId}/approve`;
        const response = await fetch(path, { method: "POST" });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(payload.error || "Approve failed");
      }
      onApprovedNext?.(nextReview(true));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Approve failed");
    } finally {
      setBusy(false);
    }
  }

  async function rejectDocument() {
    if (!rejectReason.trim()) {
      setError("A rejection reason is required.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (record.documentType === "profile_photo") {
        const response = await fetch(`/api/admin/drivers/${driverId}/profile-photo/reject`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason: rejectReason.trim() }),
        });
        if (!response.ok) throw new Error("Reject failed");
      } else if (record.documentId) {
        const path =
          record.entityType === "vehicle_document"
            ? `/api/admin/drivers/documents/vehicle/${record.documentId}/reject`
            : `/api/admin/drivers/documents/driver/${record.documentId}/reject`;
        const response = await fetch(path, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason: rejectReason.trim() }),
        });
        if (!response.ok) throw new Error("Reject failed");
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Reject failed");
    } finally {
      setBusy(false);
    }
  }

  if (typeof document === "undefined") return null;

  const previous = index > 0 ? queue[index - 1] : null;
  const next = index >= 0 && index < queue.length - 1 ? queue[index + 1] : null;
  const showVehicle = Boolean(
    vehicleRegistration &&
      (record.entityType === "vehicle_document" ||
        record.documentType.startsWith("vehicle_photo") ||
        ["phv_licence", "mot_certificate", "insurance_certificate", "v5c_logbook", "hire_agreement"].includes(
          record.documentType
        ))
  );

  return createPortal(
    <div className="fixed inset-0 z-40 flex bg-background">
      <div className="flex h-dvh min-h-0 w-full flex-col">
        <div className="flex items-start justify-between gap-3 border-b border-border px-3 py-3 sm:items-center sm:px-4">
          <div className="min-w-0">
            <h2 className="truncate text-base font-semibold sm:text-lg">{documentLabel(record.documentType)}</h2>
            <p className="truncate text-sm text-muted-foreground">
              {[driverName || "Driver", driverCode, showVehicle ? vehicleRegistration : null, phone]
                .filter(Boolean)
                .join(" · ")}
            </p>
            <p className="text-xs text-muted-foreground">
              Problem: {documentReviewProblem(record, fleetProblem)}
            </p>
            <p className="text-xs text-muted-foreground">
              Administrator action: {documentReviewBlocksJobs(record, fleetProblem, fleetJobEligibility)
                ? record.documentType === "v5c_logbook" && String(fleetProblem || "").toLowerCase().includes("cannot be calculated")
                  ? "Confirm or correct the first registration date from the existing V5C original. Request a replacement only if the date is missing from the original."
                  : record.documentType === "mot_certificate" && (record.motDue?.needsRuleReview || record.motDue?.needsDateCheck)
                    ? `${motRequiredAction(record.motDue) || "Review the missing MOT evidence"}. Confirm the compared values from the original documents.`
                    : "Confirm or correct the compared values, then request a replacement or keep the driver restricted."
                : record.documentType === "bank_statement" && String(fleetProblem || "").toLowerCase().includes("classification")
                  ? "Review the original visually. An HMRC National Insurance letter is not a bank statement. Do not save a National Insurance number from OCR."
                  : record.classificationMismatch || record.fields.some((field) => field.matchStatus === "mismatch")
                    ? "Resolve the compared mismatch. Confirm or correct the value from the original document."
                    : record.status === "approved"
                      ? "Correct a compared value only if the original document shows a different operational value."
                      : "Confirm or correct the compared values, then approve or reject."}
            </p>
            <p className="text-xs text-muted-foreground">
              Blocks jobs: {(blocksJobs ?? documentReviewBlocksJobs(record, fleetProblem, fleetJobEligibility)) ? "Yes" : "No"}
            </p>
            {remainingOperationalBlockers != null ? (
              <p className="text-xs text-muted-foreground">Remaining operational blockers: {remainingOperationalBlockers}</p>
            ) : null}
            {remainingAdministrativeActions != null ? (
              <p className="text-xs text-muted-foreground">Remaining administrative actions: {remainingAdministrativeActions}</p>
            ) : null}
            {remainingBlockers && remainingBlockers.length > 1 ? (
              <p className="text-xs text-muted-foreground">Other remaining blockers: {remainingBlockers.slice(1, 4).join(" · ")}</p>
            ) : null}
            <p className="text-xs text-muted-foreground">Compared values are listed with declared, OCR and confirmed fields.</p>
          </div>
          <Button
            type="button"
            variant="outline"
            className="shrink-0"
            onClick={() => {
              if (dirty && !window.confirm("You have unsaved changes. Close anyway?")) return;
              onClose();
            }}
          >
            Close
          </Button>
        </div>
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:grid lg:grid-cols-[55%_45%]">
          <div className="max-h-[34dvh] min-h-0 shrink-0 overflow-auto border-b border-border p-3 lg:max-h-none lg:border-b-0 lg:border-r lg:p-4">
            <DocumentPreview
              key={`${record.documentType}:${record.documentId || "none"}:${record.fileUrl || "none"}`}
              fileUrl={record.fileUrl}
              mimeType={record.mimeType}
              title={documentLabel(record.documentType)}
              documentId={record.documentType === "profile_photo" ? null : record.documentId}
              entityType={record.documentType === "profile_photo" ? null : record.entityType}
            />
          </div>
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            <div className="flex flex-col gap-2 border-b border-border px-3 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-4">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <DocumentStatusBadge status={documentReviewStatus(record)} expiryDate={record.declaredExpiry} />
                {record.classificationMismatch ? (
                  <span className="text-xs text-destructive">Wrong document</span>
                ) : null}
              </div>
              <div className="grid grid-cols-2 gap-2 sm:flex">
                <Button type="button" size="sm" variant={!issuesOnly ? "default" : "outline"} onClick={() => setIssuesOnly(false)}>
                  Show all fields
                </Button>
                <Button type="button" size="sm" variant={issuesOnly ? "default" : "outline"} onClick={() => setIssuesOnly(true)}>
                  Show issues only
                </Button>
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-auto px-3 py-3 sm:px-4">
              <div className="space-y-3">
                {standardForDocumentType(record.documentType) ? (
                  <p className="text-xs text-muted-foreground">
                    {standardForDocumentType(record.documentType)?.entity === "vehicle"
                      ? "Vehicle documentation"
                      : standardForDocumentType(record.documentType)?.entity === "operator"
                        ? "Operator documentation"
                        : "Driver documentation"}
                    {standardForDocumentType(record.documentType)?.requirement === "optional" ? " · Optional" : ""}
                    {isRequiredPhotographType(record.documentType) ? " · Required photograph" : ""}
                  </p>
                ) : null}
                <div className="grid gap-2 rounded-md border border-border p-3 text-xs sm:grid-cols-2">
                  <p>Approval: {dimensions.approvalLabel}</p>
                  <p>Extraction: {dimensions.extractionLabel}</p>
                  <p>Verification: {dimensions.verificationLabel}</p>
                  <p>Operational compliance: {dimensions.operationalCompliance.label}</p>
                </div>
                {record.identityAlternativeEvidence ? (
                  <div className="rounded-md border border-border p-3 text-sm">
                    <p>{record.identityAlternativeEvidence.reason}</p>
                    <p className="text-xs text-muted-foreground">
                      Evidence source: {record.identityAlternativeEvidence.evidenceSource}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Verification: {record.identityAlternativeEvidence.verificationState}
                    </p>
                  </div>
                ) : record.identitySatisfiedByDrivingLicence ? (
                  <p className="text-sm">
                    UK photocard driving licence can satisfy identity without a duplicate upload. Identity is not automatically approved.
                  </p>
                ) : null}
                {record.supportingEvidenceReview ? (
                  <div className="rounded-md border border-border p-3 text-sm">
                    <p>{record.supportingEvidenceReview.reason}</p>
                    <p className="text-xs text-muted-foreground">
                      Evidence source: {record.supportingEvidenceReview.evidenceSource}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Verification: {record.supportingEvidenceReview.verificationState}
                    </p>
                  </div>
                ) : null}
                {record.documentType === "mot_certificate" ? (
                  <div className="rounded-md border border-border p-3 text-sm">
                    <p>Certificate expiry: {record.motDue?.certificateExpiry ? formatUkDate(record.motDue.certificateExpiry) : record.declaredExpiry ? formatUkDate(record.declaredExpiry) : "—"}</p>
                    <p>Licensing authority: {record.motDue?.authority || "—"}</p>
                    <p>Operator MOT deadline: {formatMotOperatorDeadline(record.motDue)}</p>
                    {motOperatorDeadlineReason(record.motDue) ? (
                      <p>Reason: {motOperatorDeadlineReason(record.motDue)}</p>
                    ) : null}
                    {motRequiredAction(record.motDue) ? (
                      <p>
                        Required action: {motRequiredAction(record.motDue)}
                        {record.motDue?.needsRuleReview ? (
                          <>
                            {" · "}
                            <button
                              type="button"
                              className="underline"
                              onClick={() => {
                                const phv = queue.find((item) => item.documentType === "phv_licence");
                                if (phv) onNavigate?.(phv);
                              }}
                            >
                              Open PHV grant date
                            </button>
                          </>
                        ) : null}
                        {record.motDue?.needsDateCheck && !record.motDue.firstRegistrationDate ? (
                          <>
                            {" · "}
                            <button
                              type="button"
                              className="underline"
                              onClick={() => {
                                const v5c = queue.find((item) => item.documentType === "v5c_logbook");
                                if (v5c) onNavigate?.(v5c);
                              }}
                            >
                              Open V5C first registration
                            </button>
                          </>
                        ) : null}
                      </p>
                    ) : null}
                    <p>Job impact: {(blocksJobs ?? documentReviewBlocksJobs(record, fleetProblem, fleetJobEligibility)) ? "Restricted" : "Does not block jobs"}</p>
                    <p>Exemption: {record.motDue?.exempt ? "MOT currently not required" : "Not exempt"}</p>
                    {record.motDue?.exempt ? (
                      <p>Exemption reason: {record.motDue.exemptionReason || "New vehicle until 12 months from first registration."}</p>
                    ) : null}
                    <p className="text-xs text-muted-foreground">MOT rule: {record.motDue?.rule || "Existing authority rule"}</p>
                    {record.classificationMismatch && record.motDue?.exempt ? (
                      <p>The file in this slot is not an MOT certificate and remains in the audit trail. It does not block eligibility while the exemption is confirmed.</p>
                    ) : null}
                  </div>
                ) : null}
                {record.documentType === "v5c_logbook" ? (
                  <div className="rounded-md border border-border p-3 text-sm">
                    <p>
                      Vehicle identity: {record.v5cReview?.identityPresent ?? 0}/
                      {record.v5cReview?.identityRequired ?? 4} required identity fields present
                    </p>
                    <p>
                      Commercial category from catalogue:{" "}
                      {record.v5cReview?.derivedCategory?.categoryLabel || record.vehicleContext?.categoryLabel || "Not derived"}
                      {" · "}not printed on V5C
                    </p>
                    <p>
                      Declared vehicle year: {record.v5cReview?.declaredYear ?? record.vehicleContext?.year ?? "—"}
                      {" · "}distinct from first registration
                    </p>
                    {record.v5cReview?.keeperSectionNeedsReview ? (
                      <p>Registered keeper section requires review.</p>
                    ) : null}
                    {record.v5cReview?.keeperDiffers ? (
                      <p>Registered keeper differs from the driver. This is not automatic failure and V5C is not proof of ownership.</p>
                    ) : null}
                    {record.v5cReview?.missingRequiredPages ? (
                      <p>V5C pages 2 and 3 are required. Readable fields can still be confirmed.</p>
                    ) : null}
                    {(record.v5cReview?.discrepancies || []).map((item) => (
                      <p key={item.code} className="text-destructive">
                        {item.message}
                      </p>
                    ))}
                    {record.v5cReview?.comparison ? (
                      <div className="mt-2 overflow-x-auto">
                        <table className="w-full min-w-[420px] text-xs">
                          <thead>
                            <tr className="border-b border-border text-left">
                              <th className="py-1 pr-2">Check</th>
                              <th className="py-1 pr-2">Declared</th>
                              <th className="py-1 pr-2">V5C</th>
                              <th className="py-1 pr-2">Catalogue</th>
                              <th className="py-1 pr-2">PHV</th>
                              <th className="py-1 pr-2">MOT</th>
                              <th className="py-1">Insurance</th>
                            </tr>
                          </thead>
                          <tbody>
                            <tr className="border-b border-border/50">
                              <td className="py-1 pr-2">Registration</td>
                              <td className="py-1 pr-2">{record.v5cReview.comparison.registration.declared || "—"}</td>
                              <td className="py-1 pr-2">{record.v5cReview.comparison.registration.v5c || "—"}</td>
                              <td className="py-1 pr-2">—</td>
                              <td className="py-1 pr-2">{record.v5cReview.comparison.registration.phv || "—"}</td>
                              <td className="py-1 pr-2">{record.v5cReview.comparison.registration.mot || "—"}</td>
                              <td className="py-1">{record.v5cReview.comparison.registration.insurance || "—"}</td>
                            </tr>
                            <tr className="border-b border-border/50">
                              <td className="py-1 pr-2">Make</td>
                              <td className="py-1 pr-2">{record.v5cReview.comparison.make.declared || "—"}</td>
                              <td className="py-1 pr-2">{record.v5cReview.comparison.make.v5c || "—"}</td>
                              <td className="py-1 pr-2">—</td>
                              <td className="py-1 pr-2">{record.v5cReview.comparison.make.phv || "—"}</td>
                              <td className="py-1 pr-2">{record.v5cReview.comparison.make.mot || "—"}</td>
                              <td className="py-1">—</td>
                            </tr>
                            <tr className="border-b border-border/50">
                              <td className="py-1 pr-2">Model</td>
                              <td className="py-1 pr-2">{record.v5cReview.comparison.declaredModel || "—"}</td>
                              <td className="py-1 pr-2">{record.v5cReview.comparison.extractedModel || "—"}</td>
                              <td className="py-1 pr-2">{record.v5cReview.comparison.catalogueModel || "—"}</td>
                              <td className="py-1 pr-2">—</td>
                              <td className="py-1 pr-2">—</td>
                              <td className="py-1">—</td>
                            </tr>
                            <tr className="border-b border-border/50">
                              <td className="py-1 pr-2">Colour</td>
                              <td className="py-1 pr-2">{record.v5cReview.comparison.colour.declared || "—"}</td>
                              <td className="py-1 pr-2">{record.v5cReview.comparison.colour.v5c || "—"}</td>
                              <td className="py-1 pr-2">—</td>
                              <td className="py-1 pr-2">{record.v5cReview.comparison.colour.phv || "—"}</td>
                              <td className="py-1 pr-2">—</td>
                              <td className="py-1">—</td>
                            </tr>
                            <tr>
                              <td className="py-1 pr-2">Year</td>
                              <td className="py-1 pr-2">Declared {record.v5cReview.comparison.declaredYear ?? "—"}</td>
                              <td className="py-1 pr-2">Manufacture {record.v5cReview.comparison.manufactureYear || "—"}</td>
                              <td className="py-1 pr-2" colSpan={4}>
                                First registration {record.v5cReview.comparison.firstRegistrationDate || "—"} · distinct from manufacture year
                              </td>
                            </tr>
                          </tbody>
                        </table>
                        <p className="mt-2 text-xs text-muted-foreground">
                          Declared model, extracted model and catalogue model are shown separately. Registered vehicle model and commercial category are not overwritten silently. Unavailable OCR fields are not confirmed discrepancies. Keeper differences stay separate from vehicle identity.
                        </p>
                      </div>
                    ) : null}
                  </div>
                ) : null}
                {record.documentType === "insurance_certificate" ? (
                  <p className="text-xs text-muted-foreground">
                    Hire and Reward is shown only from explicit evidence. Uncertain coverage stays in review.
                  </p>
                ) : null}
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[520px] text-sm">
                    <thead>
                      <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                        <th className="py-2 pr-3 font-semibold">Field</th>
                        <th className="py-2 pr-3 font-semibold">Value</th>
                        <th className="py-2 font-semibold">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleFields.map((field) => {
                        const kind = fieldKind(record.documentType, field.key);
                        const state = field.reviewState || fieldReviewState(field, { notApplicable: field.notApplicable });
                        const operational = field.operational || field.confirmed || null;
                        const requirement = fieldRequirement(record.documentType, field.key);
                        return (
                          <Fragment key={field.key}>
                            <tr className={`border-b border-border/60 align-top ${highlightedField === field.key ? "bg-muted" : ""} ${state === "MISMATCH" || field.conflict ? "bg-destructive/5" : ""}`}>
                              <td className="py-2 pr-3 font-medium">
                                {fieldLabel(record.documentType, field)}
                                <div className="text-[11px] font-normal uppercase tracking-wide text-muted-foreground">
                                  {requirement === "critical"
                                    ? "Operationally critical"
                                    : requirement === "required"
                                      ? "Required"
                                      : requirement === "authority_conditional"
                                        ? "Authority-specific"
                                        : "Optional"}
                                </div>
                              </td>
                              <td className="py-2 pr-3">
                                {state === "NOT_APPLICABLE"
                                  ? "Not applicable"
                                  : operational
                                    ? displayInput(operational)
                                    : field.proposal
                                      ? "OCR proposal only"
                                      : "—"}
                                <div className="text-xs text-muted-foreground">
                                  Source: {sourceLabel(field.operationalSource)}
                                </div>
                                {field.confirmedByAdmin && field.confirmed ? (
                                  <div className="text-xs text-emerald-700">Administrator confirmed</div>
                                ) : null}
                                {field.declared && !field.confirmedByAdmin ? (
                                  <div className="text-xs text-muted-foreground">Declared, not administrator-confirmed</div>
                                ) : null}
                                {state === "MISMATCH" || field.conflict ? (
                                  <div className="text-xs text-destructive">
                                    {field.mismatchReason || "Conflicting evidence"}
                                    {field.declared || field.extracted ? (
                                      <span>
                                        {" "}
                                        Declared {field.declared ? displayInput(field.declared) : "—"} · OCR {field.extracted ? displayInput(field.extracted) : "—"}
                                      </span>
                                    ) : null}
                                  </div>
                                ) : null}
                                {requirement === "optional" && state === "MISSING" ? (
                                  <div className="text-xs text-muted-foreground">Optional field missing. This is not an operational failure.</div>
                                ) : null}
                              </td>
                              <td className="py-2">
                                <button
                                  type="button"
                                  className="text-left text-xs font-semibold uppercase tracking-wide"
                                  onClick={() => setExpanded((current) => ({ ...current, [field.key]: !current[field.key] }))}
                                >
                                  {state.replace(/_/g, " ")}
                                </button>
                              </td>
                            </tr>
                            {expanded[field.key] ? (
                              <tr className="border-b border-border/60 bg-muted/20">
                                <td colSpan={3} className="px-2 py-3">
                                  <div className="grid gap-2 text-xs sm:grid-cols-2">
                                    <p>Declared: {field.declared ? displayInput(field.declared) : "—"}</p>
                                    <p>OCR extracted: {field.extracted ? displayInput(field.extracted) : "—"}</p>
                                    <p>Administrator confirmed: {field.confirmed ? displayInput(field.confirmed) : "—"}</p>
                                    <p>Officially verified: {field.official ? displayInput(field.official) : "—"}</p>
                                    <p>Operational value: {field.operational ? displayInput(field.operational) : "—"}</p>
                                    <p>Source: {sourceLabel(field.operationalSource)}</p>
                                    <p>Blocking: {field.conflict || field.mismatchReason ? "Yes" : "No"}</p>
                                    <p>OCR confidence: {field.ocrConfidence ?? record.ocrConfidence ?? "—"}</p>
                                    <p>Evidence page: {field.evidencePage ?? "—"}</p>
                                    <p>Mismatch reason: {field.mismatchReason || "—"}</p>
                                  </div>
                                  <div className="mt-3">
                                    {kind === "date" ? (
                                      <UkDateField
                                        value={looksLikeIsoDate(values[field.key]) ? values[field.key] : parseUkDateInput(values[field.key] || "") || ""}
                                        onChange={(iso) => {
                                          setValues((current) => ({ ...current, [field.key]: iso }));
                                          setDirty(true);
                                        }}
                                      />
                                    ) : kind === "authority" ? (
                                      <select
                                        className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                                        value={values[field.key] || ""}
                                        onChange={(event) => {
                                          setValues((current) => ({ ...current, [field.key]: event.target.value }));
                                          setDirty(true);
                                        }}
                                      >
                                        <option value="">Select authority</option>
                                        {authorityOptions.map((option) => (
                                          <option key={option} value={option}>
                                            {option}
                                          </option>
                                        ))}
                                        {values[field.key] && !authorityOptions.includes(values[field.key]) ? (
                                          <option value={values[field.key]}>{values[field.key]}</option>
                                        ) : null}
                                      </select>
                                    ) : kind === "boolean" ? (
                                      <select
                                        className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                                        value={values[field.key] || ""}
                                        onChange={(event) => {
                                          setValues((current) => ({ ...current, [field.key]: event.target.value }));
                                          setDirty(true);
                                        }}
                                      >
                                        <option value="">Select</option>
                                        <option value="yes">Yes</option>
                                        <option value="no">No</option>
                                      </select>
                                    ) : (
                                      <Input
                                        value={displayInput(values[field.key] || "")}
                                        onChange={(event) => {
                                          const nextValue = REGISTRATION_KEYS.has(field.key)
                                            ? event.target.value.toUpperCase()
                                            : event.target.value;
                                          setValues((current) => ({ ...current, [field.key]: nextValue }));
                                          setDirty(true);
                                        }}
                                      />
                                    )}
                                    {field.extracted ? (
                                      <button
                                        type="button"
                                        className="mt-2 text-xs text-[#D6B25E] underline-offset-2 hover:underline"
                                        onClick={() => {
                                          setValues((current) => ({ ...current, [field.key]: field.extracted || "" }));
                                          setDirty(true);
                                        }}
                                      >
                                        Use OCR proposal
                                      </button>
                                    ) : null}
                                    <label className="mt-2 flex items-center gap-2 text-sm">
                                      <input
                                        type="checkbox"
                                        checked={Boolean(confirmKeys[field.key])}
                                        onChange={(event) => {
                                          setConfirmKeys((current) => ({ ...current, [field.key]: event.target.checked }));
                                          setDirty(true);
                                        }}
                                      />
                                      Confirm this field
                                    </label>
                                  </div>
                                </td>
                              </tr>
                            ) : null}
                          </Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                {!structured && record.fields.length === 0 && documentHasExpiry(record.documentType) && record.declaredExpiry ? (
                  <p className="pt-1 text-sm text-muted-foreground">
                    Expiry: {formatUkDate(record.declaredExpiry)}
                  </p>
                ) : null}
                {localNote ? <p className="text-sm text-muted-foreground">{localNote}</p> : null}
                {rejectOpen ? (
                  <div className="rounded-md border border-border p-3">
                    <label className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Rejection reason</label>
                    <Input
                      className="mt-2"
                      value={rejectReason}
                      onChange={(event) => setRejectReason(event.target.value)}
                      placeholder="Reason required"
                    />
                    <div className="mt-2 flex gap-2">
                      <Button type="button" variant="destructive" disabled={busy} onClick={() => void rejectDocument()}>
                        Confirm reject
                      </Button>
                      <Button type="button" variant="outline" onClick={() => setRejectOpen(false)}>
                        Cancel
                      </Button>
                    </div>
                  </div>
                ) : null}
              </div>
              {error && <p className="mt-3 text-sm text-destructive">{error}</p>}
            </div>
            <div className="border-t border-border bg-background px-3 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-4">
              <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
                <Button type="button" variant="outline" disabled={!previous} onClick={() => previous && onNavigate?.(previous)}>
                  Previous
                </Button>
                <Button type="button" variant="outline" disabled={!next} onClick={() => next && onNavigate?.(next)}>
                  Next
                </Button>
                <Button type="button" className="bg-emerald-500 text-white hover:bg-emerald-600" onClick={() => setWhatsappOpen(true)}>
                  WhatsApp
                </Button>
                <Button type="button" variant="destructive" onClick={() => setRejectOpen(true)}>
                  Reject
                </Button>
                <Button type="button" variant="outline" disabled={busy || !structured} onClick={() => confirmProposedFieldsAfterOriginal()}>
                  Confirm OCR after original
                </Button>
                <Button type="button" variant="outline" disabled={busy || !structured} onClick={() => void saveChanges()}>
                  Save review
                </Button>
                {highlightedField || fleetProblem || dirty ? (
                  <Button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void saveChanges().then((saved) => {
                        if (saved) onApprovedNext?.(nextReview(false));
                      })
                    }
                  >
                    Save and next problem
                  </Button>
                ) : null}
                {onSaveAndNextDriver ? (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busy}
                    onClick={() =>
                      void saveChanges().then((saved) => {
                        if (saved) onSaveAndNextDriver();
                      })
                    }
                  >
                    Save and Next Driver
                  </Button>
                ) : null}
                {documentReviewStatus(record) === "approved" ? null : (
                  <Button type="button" disabled={busy || (!record.documentId && record.documentType !== "profile_photo")} onClick={() => void approveAndNext()}>
                    Approve & Next
                  </Button>
                )}
                <div className="relative col-span-2 sm:col-span-1 sm:ml-auto">
                  <Button type="button" variant="outline" className="w-full sm:w-auto" onClick={() => setMenuOpen((value) => !value)}>
                    More Actions
                  </Button>
                  {menuOpen && (
                    <div className="absolute bottom-12 right-0 z-10 w-48 rounded-md border border-border bg-card p-2 text-sm shadow">
                      {onDownload ? (
                        <button type="button" className="block w-full rounded px-2 py-1 text-left hover:bg-muted" onClick={() => { setMenuOpen(false); onDownload(); }}>
                          Download
                        </button>
                      ) : null}
                      {onReplace ? (
                        <button type="button" className="block w-full rounded px-2 py-1 text-left hover:bg-muted" onClick={() => { setMenuOpen(false); onReplace(); }}>
                          Replace
                        </button>
                      ) : null}
                      {onHistory ? (
                        <button type="button" className="block w-full rounded px-2 py-1 text-left hover:bg-muted" onClick={() => { setMenuOpen(false); onHistory(); }}>
                          History
                        </button>
                      ) : null}
                      <button
                        type="button"
                        className="block w-full rounded px-2 py-1 text-left hover:bg-muted"
                        onClick={() => {
                          setMenuOpen(false);
                          void saveChanges();
                        }}
                      >
                        Confirm selected fields
                      </button>
                      <button
                        type="button"
                        className="block w-full rounded px-2 py-1 text-left hover:bg-muted"
                        onClick={() => {
                          setMenuOpen(false);
                          setLocalNote("Legitimate difference noted locally. Save review to persist confirmed fields. Document approval is separate.");
                        }}
                      >
                        Confirm legitimate difference
                      </button>
                      <button
                        type="button"
                        className="block w-full rounded px-2 py-1 text-left hover:bg-muted"
                        onClick={() => {
                          setMenuOpen(false);
                          setLocalNote(
                            record.motDue?.exempt
                              ? "Exemption is confirmed by the applicable authority rule and first registration date. The unrelated file stays in the audit trail."
                              : "Exemption is not confirmed from the currently available dates and authority rule."
                          );
                        }}
                      >
                        Verify exemption
                      </button>
                      <button
                        type="button"
                        className="block w-full rounded px-2 py-1 text-left hover:bg-muted"
                        onClick={() => {
                          setMenuOpen(false);
                          setLocalNote("Marked for official verification. Official verification remains separate from document approval.");
                        }}
                      >
                        Mark for official verification
                      </button>
                      <button
                        type="button"
                        className="block w-full rounded px-2 py-1 text-left hover:bg-muted"
                        onClick={() => {
                          setMenuOpen(false);
                          setLocalNote("Missing page request prepared locally. No notification was sent.");
                        }}
                      >
                        Request missing page
                      </button>
                      <button
                        type="button"
                        className="block w-full rounded px-2 py-1 text-left hover:bg-muted"
                        onClick={() => {
                          setMenuOpen(false);
                          setLocalNote("Replacement request prepared locally. No notification was sent.");
                        }}
                      >
                        Request replacement
                      </button>
                      <button
                        type="button"
                        className="block w-full rounded px-2 py-1 text-left hover:bg-muted"
                        onClick={() => {
                          setMenuOpen(false);
                          setLocalNote("Supporting evidence request prepared locally. No notification was sent.");
                        }}
                      >
                        Request supporting evidence
                      </button>
                      <button
                        type="button"
                        className="block w-full rounded px-2 py-1 text-left hover:bg-muted"
                        onClick={() => {
                          setMenuOpen(false);
                          setLocalNote("Marked for review locally. Production status was not changed.");
                        }}
                      >
                        Mark for review
                      </button>
                      <button
                        type="button"
                        className="block w-full rounded px-2 py-1 text-left hover:bg-muted"
                        onClick={() => {
                          setMenuOpen(false);
                          setLocalNote("Targeted rescan noted locally. No bulk OCR scan was started.");
                        }}
                      >
                        Targeted rescan
                      </button>
                      <button
                        type="button"
                        className="block w-full rounded px-2 py-1 text-left hover:bg-muted"
                        onClick={() => {
                          setMenuOpen(false);
                          const reason = window.prompt("Enter a valid reason before marking this requirement not applicable.");
                          if (!reason || !reason.trim()) {
                            setLocalNote("Not applicable was not marked. A valid reason is required.");
                            return;
                          }
                          setLocalNote(`Not applicable noted locally with reason: ${reason.trim()}. Document approval is separate. No notification was sent.`);
                        }}
                      >
                        Mark not applicable
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      <WhatsAppMessageModal
        open={whatsappOpen}
        onOpenChange={setWhatsappOpen}
        driverName={driverName}
        phone={phone}
        issues={whatsappIssues}
      />
    </div>,
    document.body
  );
}
