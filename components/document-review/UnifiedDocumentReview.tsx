"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DocumentPreview } from "@/components/document-intelligence/DocumentPreview";
import { UkDateField } from "@/components/documents/UkDateField";
import { DocumentStatusBadge } from "@/components/documents/DocumentStatusBadge";
import { AuthoritySelect } from "./AuthoritySelect";
import { WhatsAppMessageModal, type WhatsAppIssue } from "./WhatsAppMessageModal";
import { photoStatus } from "@/lib/compliance/dossier";
import { formatMotOperatorDeadline, motOperatorDeadlineReason } from "@/lib/compliance/mot-display";
import { notifyComplianceChanged } from "@/lib/compliance/refresh-bus";
import { approvalBlockers, nextReviewIssue } from "@/lib/compliance/review-engine";
import { canonicalAuthority } from "@/lib/document-intelligence/authority-catalogue";
import { CORRECTABLE_TYPES, DRIVER_SLOTS, VEHICLE_SLOTS, type ClassificationAction } from "@/lib/document-intelligence/classification-review";
import { isPhotographStandardType } from "@/lib/document-intelligence/document-standards";
import { fieldRequirement } from "@/lib/document-intelligence/document-status-dimensions";
import { fieldsForDocumentType, isStructuredDocumentType } from "@/lib/document-intelligence/field-catalog";
import { sourceLabel } from "@/lib/document-intelligence/field-review-state";
import { fetchCompliancePayload, useDocumentCompliance } from "@/lib/document-intelligence/hooks/useDocumentCompliance";
import { reviewVisibleFields } from "@/lib/document-intelligence/pco-name-fields";
import { looksLikeNoise, VRM_KEYS, type ReconciliationState } from "@/lib/document-intelligence/reconciliation";
import type { DocumentComplianceRecord, DriverCompliancePayload, FieldComparison } from "@/lib/document-intelligence/types";
import { documentLabel } from "@/lib/features/documents/document-display";
import { formatUkDate, formatUkDateTime, looksLikeIsoDate, parseUkDateInput } from "@/lib/utils/uk-date";

const STATE_LABELS: Record<ReconciliationState, string> = {
  empty: "Empty",
  match: "Matches",
  confirmed: "Confirmed",
  resolved: "Confirmed",
  unconfirmed: "Not confirmed",
  proposal: "OCR only",
  conflict: "Conflict",
  invalid: "Check value",
  difference: "Minor difference",
};

const SELECT_CLASS = "h-10 w-full rounded-md border border-input bg-background px-3 text-sm";
const QUEUE_STATE_KEY = "vl-driver-review-queue";

const show = (value: string | null | undefined) => (!value ? "—" : looksLikeIsoDate(value) ? formatUkDate(value, "") : value);
const kindOf = (type: string, key: string) => fieldsForDocumentType(type).find((field) => field.key === key)?.kind || "text";
const sameDoc = (a: { documentType: string | null; vehicleId?: string | null }, b: { documentType: string | null; vehicleId?: string | null }) =>
  a.documentType === b.documentType && (a.vehicleId || null) === (b.vehicleId || null);
const typeLabel = (type: string | null | undefined) => (!type || type === "unknown" ? "Unknown" : type === "hmrc_ni_letter" ? "HMRC National Insurance letter" : documentLabel(type));

function currentValue(field: FieldComparison) {
  return field.operational || field.confirmed || field.declared || "";
}

function editableValue(type: string, field: FieldComparison) {
  const value = currentValue(field);
  const kind = kindOf(type, field.key);
  if (kind === "authority") return canonicalAuthority(value, type) || "";
  if (kind === "boolean") return /^(yes|true)$/i.test(value) ? "yes" : /^(no|false)$/i.test(value) ? "no" : "";
  if (kind === "date") return looksLikeIsoDate(value) ? value.slice(0, 10) : parseUkDateInput(value) || "";
  return value;
}

async function send(url: string, method: string, body?: unknown) {
  const response = await fetch(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || "The change could not be saved");
  return payload;
}

type HistoryRow = { id: string; layer: string; field_key: string; old_value: string | null; new_value: string | null; created_at: string };

function historyText(row: HistoryRow) {
  const parse = (value: string | null) => {
    try { return value && value.startsWith("{") ? JSON.parse(value) : null; } catch { return null; }
  };
  const next = parse(row.new_value);
  const old = parse(row.old_value);
  if (row.layer === "classification_review" && next) return `Document type ${String(next.action).replace(/_/g, " ")}: ${typeLabel(next.type)} (OCR read ${typeLabel(next.ocrClassifiedAs)})`;
  if (row.layer === "vrm_review" && next) return `Registration ${show(next.raw)} → ${show(next.accepted)}${next.proposed ? ` (suggested ${next.proposed})` : ""}`;
  if (row.layer === "field_review" && old) return `${row.field_key.replace(/_/g, " ")} confirmed as ${show(row.new_value)} (declared ${show(old.declared)}, OCR ${show(old.ocr)})`;
  if (row.field_key === "*") return row.layer === "ocr_extracted" ? "OCR scan completed" : "Fields confirmed";
  return `${row.field_key.replace(/_/g, " ")}: ${show(row.old_value)} → ${show(row.new_value)}`;
}

export function UnifiedDocumentReview({
  driverId,
  driverName,
  driverCode,
  vehicleRegistration,
  phone,
  record: initialRecord,
  highlightedField,
  queue: initialQueue,
  onClose,
  onApprovedNext,
  onNavigate,
  onDownload,
  onReplace,
  onSaved,
  onSaveAndNextDriver,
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
  const router = useRouter();
  const { data } = useDocumentCompliance(driverId);
  const [latest, setLatest] = useState<DriverCompliancePayload | null>(null);
  const [focus, setFocus] = useState<{ documentType: string; vehicleId: string | null; field: string | null }>({
    documentType: initialRecord.documentType,
    vehicleId: initialRecord.vehicleId,
    field: highlightedField || null,
  });
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [showAll, setShowAll] = useState(false);
  const [editing, setEditing] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [whatsappOpen, setWhatsappOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [reasonFor, setReasonFor] = useState<"reject" | "replace" | null>(null);
  const [reason, setReason] = useState("");
  const [classMode, setClassMode] = useState<"correct" | "move" | null>(null);
  const [classOpen, setClassOpen] = useState(false);
  const [classType, setClassType] = useState("");
  const [history, setHistory] = useState<HistoryRow[] | null>(null);

  useEffect(() => {
    if (data) setLatest(data);
  }, [data]);

  const payload = latest?.driverId === driverId ? latest : null;
  const review = payload?.review;
  const queue = useMemo(() => {
    if (!payload) return initialQueue;
    const slots = payload.dossier?.slots || [];
    const ordered = slots.map((slot) => payload.documents.find((doc) => sameDoc(doc, slot))).filter((doc): doc is DocumentComplianceRecord => Boolean(doc?.fileUrl));
    return ordered.length ? ordered : payload.documents.filter((doc) => doc.fileUrl);
  }, [payload, initialQueue]);
  const record = payload?.documents.find((doc) => sameDoc(doc, focus)) || initialRecord;
  const type = record.documentType;
  const structured = isStructuredDocumentType(type) && Boolean(record.documentId);
  const photo = isPhotographStandardType(type);
  const blockers = record.review?.blockers || [];
  const classification = record.review?.classification;
  const exempt = record.review?.exempt === true;
  const focusField = focus.field || blockers.find((item) => item.fieldKey)?.fieldKey || null;
  const docKey = `${type}:${record.vehicleId || ""}`;

  useEffect(() => {
    setDraft({});
    setEditing({});
    setShowAll(false);
    setError(null);
    setNotice(null);
    setReasonFor(null);
    setReason("");
    setClassMode(null);
    setClassOpen(false);
    setClassType("");
    setHistory(null);
    setMenuOpen(false);
  }, [docKey]);

  const loaded = Boolean(payload);
  useEffect(() => {
    if (!focusField || !loaded) return;
    const timer = setTimeout(() => document.getElementById(`review-field-${focusField}`)?.scrollIntoView({ block: "center", behavior: "smooth" }), 100);
    return () => clearTimeout(timer);
  }, [focusField, docKey, loaded]);

  const isIssue = (field: FieldComparison) =>
    field.key === focusField || field.reconciliation?.needsAction === true || blockers.some((item) => item.fieldKey === field.key);
  const allFields = reviewVisibleFields(record.fields).filter((field) => !field.notApplicable || field.key === focusField || isIssue(field));
  const issueFields = allFields.filter((field) => field.reconciliation?.needsAction === true || blockers.some((item) => item.fieldKey === field.key));
  const mainFields = allFields.filter((field) => {
    const role = fieldRequirement(type, field.key);
    return isIssue(field) || role === "critical" || role === "required" || field.key in draft;
  });
  const visible = showAll || !mainFields.length ? allFields : [...mainFields].sort((a, b) => Number(isIssue(b)) - Number(isIssue(a)));
  const dirty = Object.keys(draft).length > 0;
  const index = queue.findIndex((item) => sameDoc(item, record));
  const approved = record.status === "approved";
  const plate = record.vehicleContext?.plate || vehicleRegistration;

  const go = (target: { documentType: string | null; vehicleId?: string | null }, field: string | null = null, source = payload) => {
    if (!target.documentType) return;
    const next = { documentType: target.documentType, vehicleId: target.vehicleId || null, field };
    setFocus(next);
    const found = (source?.documents || initialQueue).find((doc) => sameDoc(doc, next));
    if (found) onNavigate?.(found);
  };

  const publish = (next: DriverCompliancePayload) => {
    setLatest(next);
    notifyComplianceChanged(driverId, next);
    onSaved?.();
    return next;
  };

  const target = { entityType: record.entityType, documentId: record.documentId, documentType: type };

  async function saveFields(fields: Record<string, string>) {
    const clean: Record<string, string> = {};
    for (const [key, value] of Object.entries(fields)) {
      if (!value.trim()) continue;
      clean[key] = VRM_KEYS.has(key) ? value.trim().toUpperCase() : value.trim();
    }
    if (!Object.keys(clean).length) return payload;
    const next = (await send(`/api/admin/drivers/${driverId}/document-compliance/fields`, "PATCH", { ...target, fields: clean, partial: true, onlyIncoming: true })) as DriverCompliancePayload;
    setDraft((current) => Object.fromEntries(Object.entries(current).filter(([key]) => !(key in clean))));
    setEditing({});
    return publish(next);
  }

  async function run(task: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await task();
    } catch (err) {
      setError(err instanceof Error ? err.message : "The change could not be saved");
    } finally {
      setBusy(false);
    }
  }

  function advance(next: DriverCompliancePayload | null) {
    const following = nextReviewIssue(next?.review, record);
    if (following) return go(following, following.fieldKey, next);
    if (onApprovedNext && !next?.review) return onApprovedNext(null);
    setNotice(next?.review?.blockers.length ? "No more issues an admin can fix here. The rest need the driver or another page." : "No more issues for this driver.");
  }

  async function nextDriver() {
    if (onSaveAndNextDriver) return onSaveAndNextDriver();
    let ids: string[] = [];
    try { ids = JSON.parse(sessionStorage.getItem(QUEUE_STATE_KEY) || "{}").driverIds || []; } catch { ids = []; }
    let next = ids.includes(driverId) ? ids[ids.indexOf(driverId) + 1] : undefined;
    if (!next) {
      next = (await send(`/api/admin/drivers/fleet-status?nextAfter=${driverId}`, "GET")).nextDriverId;
    }
    if (next) router.push(`/documents/review?driver=${next}`);
    else setNotice("There is no next driver in the queue.");
  }

  const docPath = record.entityType === "vehicle_document" ? "vehicle" : "driver";
  const actionUrl = (action: "approve" | "reject") =>
    type === "profile_photo" ? `/api/admin/drivers/${driverId}/profile-photo/${action}` : `/api/admin/drivers/documents/${docPath}/${record.documentId}/${action}`;

  // Values an admin accepts by choosing Confirm & approve: untouched, non-conflicting, required fields.
  const autoConfirm: Record<string, string> = {};
  if (structured && !approved) {
    for (const field of allFields) {
      if (field.key in draft || field.confirmed || field.reconciliation?.needsAction) continue;
      const role = fieldRequirement(type, field.key);
      if (role !== "critical" && role !== "required" && !blockers.some((item) => item.fieldKey === field.key)) continue;
      const value = editableValue(type, field) || field.extracted || "";
      if (value && !looksLikeNoise(field.key, value)) autoConfirm[field.key] = value;
    }
  }
  const problems = approvalBlockers({ documentType: type, fields: record.fields, draft: { ...autoConfirm, ...draft }, classification, exempt, vehiclePlate: plate });

  const approve = () =>
    run(async () => {
      await saveFields({ ...autoConfirm, ...draft });
      await send(actionUrl("approve"), "POST");
      advance(publish(await fetchCompliancePayload(driverId, true)));
    });

  const classify = (action: ClassificationAction, chosen?: string, note?: string) =>
    run(async () => {
      const body = await send(`/api/admin/drivers/${driverId}/document-compliance/review`, "POST", { ...target, action, type: chosen, note, checkedOriginal: true, vehicleId: review?.eligibility?.vehicleId });
      const next = publish(body.payload);
      setClassMode(null);
      setClassOpen(false);
      setReasonFor(null);
      setReason("");
      if (action === "move") {
        const moved = next.documents.find((doc) => doc.documentId === body.target.documentId);
        if (moved) go(moved, null, next);
      } else setNotice("Saved.");
    });

  const submitReason = () => {
    if (!reason.trim()) return setError("Enter a reason.");
    if (reasonFor === "replace") return classify("request_replacement", undefined, reason.trim());
    return run(async () => {
      await send(actionUrl("reject"), "POST", { reason: reason.trim() });
      setReasonFor(null);
      setReason("");
      advance(publish(await fetchCompliancePayload(driverId, true)));
    });
  };

  const openHistory = () =>
    run(async () => {
      const body = await send(`/api/admin/drivers/${driverId}/document-compliance/review?documentId=${record.documentId}`, "GET");
      setHistory(body.history);
    });

  const whatsappIssues: WhatsAppIssue[] = [];
  if (!record.fileUrl && !exempt) whatsappIssues.push({ key: "missing", label: `${documentLabel(type)} is missing`, kind: "missing" });
  if (record.status === "rejected") whatsappIssues.push({ key: "replacement", label: `${documentLabel(type)} needs a replacement`, kind: "replacement" });
  if (blockers.some((item) => item.kind === "expired")) whatsappIssues.push({ key: "expired", label: `${documentLabel(type)} has expired`, kind: "expired" });
  if (classification?.state === "corrected") whatsappIssues.push({ key: "incorrect", label: `${documentLabel(type)} is the wrong document`, kind: "incorrect" });

  if (typeof document === "undefined") return null;

  const slot = payload?.dossier?.slots.find((item) => sameDoc(item, record));
  const statusLabel = photo ? photoStatus(record.status, record.fileUrl) : slot?.statusLabel;
  const dimensions = record.statusDimensions;
  const setValue = (key: string, value: string) => setDraft((current) => ({ ...current, [key]: value }));
  const showClass = structured && classification && (classOpen || focusField === "_classification" || ["needs_review", "corrected"].includes(classification.state));
  const classChoices = (classMode === "move" ? [...DRIVER_SLOTS, ...VEHICLE_SLOTS] : CORRECTABLE_TYPES).filter((item) => item !== type);
  const remaining = review?.blockers.length ?? 0;

  return createPortal(
    <div className="fixed inset-0 z-40 flex bg-background" role="dialog" aria-modal="true" aria-label={`Review ${documentLabel(type)}`}>
      <div className="flex h-dvh min-h-0 w-full flex-col">
        <div className="flex items-start justify-between gap-3 border-b border-border px-3 py-3 sm:items-center sm:px-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-base font-semibold sm:text-lg">{documentLabel(type)}</h2>
              <DocumentStatusBadge status={record.status} expiryDate={record.declaredExpiry} label={statusLabel} />
              {blockers.length ? <DocumentStatusBadge label="Blocks jobs" /> : null}
            </div>
            <p className="mt-1 truncate text-sm text-muted-foreground">
              {[driverName || payload?.driverName || "Driver", driverCode, record.vehicleId ? plate : null].filter(Boolean).join(" · ")}
              {review?.eligibility ? ` · ${review.eligibility.jobEligibility === "Ready" ? "Job Ready" : `${remaining} ${remaining === 1 ? "issue" : "issues"} remaining`}` : ""}
            </p>
          </div>
          <Button type="button" variant="outline" className="shrink-0" onClick={() => { if (!dirty || window.confirm("You have unsaved changes. Close anyway?")) onClose(); }}>
            Close
          </Button>
        </div>
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:grid lg:grid-cols-[55%_45%]">
          <div className="max-h-[32dvh] min-h-0 shrink-0 overflow-auto border-b border-border p-3 lg:max-h-none lg:border-b-0 lg:border-r lg:p-4">
            <DocumentPreview
              key={`${type}:${record.documentId || "none"}:${record.fileUrl || "none"}`}
              fileUrl={record.fileUrl}
              mimeType={record.mimeType}
              title={documentLabel(type)}
              documentId={type === "profile_photo" ? null : record.documentId}
              entityType={type === "profile_photo" ? null : record.entityType}
            />
          </div>
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 space-y-3 overflow-auto px-3 py-3 sm:px-4">
              {!payload ? <p className="text-sm text-muted-foreground">Loading review…</p> : null}
              {blockers.filter((item) => !item.fieldKey || (item.kind !== "field" && item.kind !== "conflict" && item.kind !== "classification")).map((item) => (
                <div key={item.id} className="rounded-md border border-amber-500/30 bg-amber-500/10 p-3 text-sm">
                  <p className="font-medium">{item.reason}</p>
                  <p className="text-muted-foreground">{item.action} · {item.owner}</p>
                </div>
              ))}

              {photo ? (
                <div className="space-y-2 rounded-md border border-border p-3 text-sm">
                  <p className="font-medium">Visual check</p>
                  <p className="text-muted-foreground">
                    {type === "profile_photo" ? "Check that the photo is clear and matches the person on the licence." : "Check that the photo is clear and shows this vehicle."}
                    {record.vehicleContext ? ` ${[record.vehicleContext.make, record.vehicleContext.model, record.vehicleContext.colour, record.vehicleContext.plate].filter(Boolean).join(" · ")}` : ""}
                  </p>
                </div>
              ) : null}

              {structured && dimensions && record.review ? (
                <dl className="grid grid-cols-2 gap-2 rounded-md border border-border p-3 text-xs sm:grid-cols-3">
                  {[
                    ["Approval", dimensions.approvalLabel],
                    ["OCR", dimensions.extractionLabel],
                    ["Field check", dimensions.verificationLabel],
                    ["Data quality", record.review.dataQuality],
                    ["Job impact", record.review.operational],
                  ].map(([label, value]) => (
                    <div key={label}><dt className="text-muted-foreground">{label}</dt><dd className="font-medium">{value}</dd></div>
                  ))}
                </dl>
              ) : null}

              {showClass && classification ? (
                <section id="review-field-_classification" className="space-y-2 rounded-md border border-amber-500/30 p-3 text-sm">
                  <p className="font-medium">Document type</p>
                  <p>{classification.message || "Check that the original matches this slot."}</p>
                  <p className="text-muted-foreground">
                    Slot: {typeLabel(type)} · OCR read: {typeLabel(classification.ocrClassifiedAs)}
                    {classification.state === "corrected" ? ` · Recorded as: ${typeLabel(classification.effectiveType)}` : ""}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" disabled={busy} onClick={() => void classify("confirm")}>Confirm document type</Button>
                    <Button size="sm" variant="outline" disabled={busy} onClick={() => { setClassMode("correct"); setClassType(CORRECTABLE_TYPES.includes(classification.ocrClassifiedAs || "") ? classification.ocrClassifiedAs! : ""); }}>Correct document type</Button>
                    <Button size="sm" variant="outline" disabled={busy} onClick={() => { setClassMode("move"); setClassType(classification.suggestedSlot || ""); }}>Move to correct slot</Button>
                    <Button size="sm" variant="outline" disabled={busy} onClick={() => setReasonFor("replace")}>Request replacement</Button>
                  </div>
                  {classMode ? (
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <select aria-label="Correct document type" className={SELECT_CLASS} value={classType} onChange={(event) => setClassType(event.target.value)}>
                        <option value="">Choose type</option>
                        {classChoices.map((item) => <option key={item} value={item}>{typeLabel(item)}</option>)}
                      </select>
                      <Button disabled={busy || !classType} onClick={() => void classify(classMode, classType)}>{classMode === "move" ? "Move file" : "Save type"}</Button>
                    </div>
                  ) : null}
                </section>
              ) : null}

              {reasonFor ? (
                <div className="space-y-2 rounded-md border border-border p-3">
                  <label className="text-sm font-medium">{reasonFor === "replace" ? "Why is a replacement needed?" : "Rejection reason"}</label>
                  <Input autoFocus value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Reason" />
                  <div className="flex gap-2">
                    <Button variant="destructive" disabled={busy} onClick={() => void submitReason()}>{reasonFor === "replace" ? "Request replacement" : "Reject"}</Button>
                    <Button variant="outline" onClick={() => setReasonFor(null)}>Cancel</Button>
                  </div>
                </div>
              ) : null}

              {type === "mot_certificate" ? (
                <div className="space-y-1 rounded-md border border-border p-3 text-sm">
                  {exempt ? (
                    <>
                      <p className="font-medium">MOT exempt{record.motDue?.exemptionUntil ? ` until ${formatUkDate(record.motDue.exemptionUntil)}` : ""}</p>
                      <p className="text-muted-foreground">{classification?.state === "exempt_irrelevant" ? classification.message : "No MOT certificate is needed while the exemption applies."}</p>
                    </>
                  ) : (
                    <>
                      <p>MOT due: <span className="font-medium">{formatMotOperatorDeadline(record.motDue)}</span></p>
                      {motOperatorDeadlineReason(record.motDue) ? <p className="text-muted-foreground">{motOperatorDeadlineReason(record.motDue)}</p> : null}
                      {(review?.blockers || []).filter((item) => item.code.startsWith("MOT_NEEDS") && item.documentType !== type).map((item) => (
                        <Button key={item.id} size="sm" variant="outline" onClick={() => go(item, item.fieldKey)}>Open {item.documentLabel}: {item.fieldLabel}</Button>
                      ))}
                    </>
                  )}
                </div>
              ) : null}

              {record.identityAlternativeEvidence || record.supportingEvidenceReview ? (
                <p className="text-sm text-muted-foreground">{(record.identityAlternativeEvidence || record.supportingEvidenceReview)?.reason}</p>
              ) : null}

              {structured && !exempt ? (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium">{issueFields.length ? `${issueFields.length} ${issueFields.length === 1 ? "field" : "fields"} to check` : "Fields"}</p>
                    {mainFields.length && mainFields.length < allFields.length ? (
                      <button type="button" className="text-xs underline text-muted-foreground" onClick={() => setShowAll((value) => !value)}>{showAll ? "Show fewer fields" : "Show all fields"}</button>
                    ) : null}
                  </div>
                  {visible.map((field) => {
                    const rec = field.reconciliation;
                    const kind = kindOf(type, field.key);
                    const issue = isIssue(field);
                    const blocker = blockers.find((item) => item.fieldKey === field.key);
                    const open = issue || editing[field.key] || field.key in draft;
                    const value = draft[field.key] ?? editableValue(type, field);
                    const suggestion = rec?.suggestion || (blocker && !rec?.needsAction && field.extracted && !looksLikeNoise(field.key, field.extracted) ? field.extracted : null);
                    const quick = suggestion && (kind !== "authority" || canonicalAuthority(suggestion, type)) && (kind !== "boolean" || /^(yes|no)$/i.test(suggestion)) && (kind !== "date" || looksLikeIsoDate(suggestion)) ? (kind === "boolean" ? suggestion.toLowerCase() : suggestion) : null;
                    const state = rec?.state || (field.confirmed ? "confirmed" : "unconfirmed");
                    return (
                      <div key={field.key} id={`review-field-${field.key}`} className={`rounded-md border p-3 text-sm ${field.key === focusField ? "border-[#D6B25E] ring-1 ring-[#D6B25E]/50" : issue ? "border-amber-500/30" : "border-border"}`}>
                        <button type="button" className="flex w-full items-start justify-between gap-3 text-left" onClick={() => setEditing((current) => ({ ...current, [field.key]: !current[field.key] }))}>
                          <span className="min-w-0">
                            <span className="block text-xs text-muted-foreground">{field.label}</span>
                            <span className="block break-words font-medium">{show(currentValue(field) || field.extracted)}</span>
                          </span>
                          <span className={`shrink-0 text-xs ${rec?.needsAction ? "text-amber-500" : state === "confirmed" || state === "resolved" || state === "match" ? "text-green-500" : "text-muted-foreground"}`}>
                            {field.key in draft ? "Unsaved" : STATE_LABELS[state]}
                          </span>
                        </button>
                        {open ? (
                          <div className="mt-2 space-y-2">
                            {rec?.needsAction || blocker ? (
                              <div>
                                <p className="text-amber-500">{rec?.vrm && rec.needsAction ? `${rec.vrm.label}: ` : ""}{rec?.needsAction ? rec.reason : blocker?.reason}</p>
                                <p className="text-xs text-muted-foreground">{rec?.needsAction ? rec.resolution : blocker?.action}</p>
                              </div>
                            ) : null}
                            <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                              {[
                                ["Declared", field.declared],
                                ["OCR", field.extracted],
                                ["Confirmed", field.confirmed],
                                [rec?.authoritativeSource ? `In use (${rec.authoritativeSource})` : "In use", rec ? rec.authoritative : field.operational],
                              ].map(([label, item]) => (
                                <div key={label} className="min-w-0"><dt className="text-muted-foreground">{label}</dt><dd className="break-words">{show(item)}</dd></div>
                              ))}
                            </dl>
                            {state === "resolved" ? <p className="text-xs text-muted-foreground">Earlier differences were resolved by the confirmation and stay in the history.</p> : null}
                            {!rec ? <p className="text-xs text-muted-foreground">{sourceLabel(field.operationalSource)}</p> : null}
                            {quick ? (
                              <div className="flex flex-wrap items-center gap-2 rounded bg-muted/50 p-2">
                                <span className="min-w-0 flex-1 break-words text-xs">{rec?.suggestionLabel || "OCR suggestion"}: <strong>{show(quick)}</strong></span>
                                <Button size="sm" disabled={busy} onClick={() => void run(async () => { await saveFields({ [field.key]: quick }); setNotice(`${field.label} confirmed.`); })}>Confirm {quick.length <= 16 ? show(quick) : "value"}</Button>
                              </div>
                            ) : null}
                            {kind === "date" ? (
                              <UkDateField value={value} onChange={(iso) => setValue(field.key, iso)} />
                            ) : kind === "authority" ? (
                              <AuthoritySelect documentType={type} value={value} onChange={(next) => setValue(field.key, next)} />
                            ) : kind === "boolean" || field.key === "test_result" ? (
                              <select aria-label={field.label} className={SELECT_CLASS} value={kind === "boolean" ? value : value.toUpperCase()} onChange={(event) => setValue(field.key, event.target.value)}>
                                <option value="">Select</option>
                                {(kind === "boolean" ? [["yes", "Yes"], ["no", "No"]] : [["PASS", "Pass"], ["FAIL", "Fail"]]).map(([option, label]) => <option key={option} value={option}>{label}</option>)}
                              </select>
                            ) : (
                              <Input aria-label={field.label} value={value} onChange={(event) => setValue(field.key, VRM_KEYS.has(field.key) ? event.target.value.toUpperCase() : event.target.value)} />
                            )}
                            <div className="flex flex-wrap gap-3 text-xs">
                              {value && !(field.key in draft) && (!field.confirmed || issue) ? (
                                <button type="button" className="underline" onClick={() => setValue(field.key, value)}>Keep this value</button>
                              ) : null}
                              {!quick && field.extracted && field.extracted !== value && kind !== "boolean" && (kind !== "authority" || canonicalAuthority(field.extracted, type)) ? (
                                <button type="button" className="underline" onClick={() => setValue(field.key, field.extracted!)}>Use OCR value</button>
                              ) : null}
                              {field.key in draft ? (
                                <button type="button" className="underline text-muted-foreground" onClick={() => setDraft(({ [field.key]: _removed, ...rest }) => rest)}>Undo</button>
                              ) : null}
                            </div>
                            {type === "insurance_certificate" && VRM_KEYS.has(field.key) ? <p className="text-xs text-muted-foreground">A matching registration does not prove insurance cover.</p> : null}
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              ) : null}

              {record.v5cReview?.comparison ? (
                <details className="rounded-md border border-border p-3 text-sm">
                  <summary className="cursor-pointer font-medium">Compare with other vehicle documents</summary>
                  <div className="mt-2 overflow-x-auto">
                    <table className="w-full min-w-[420px] text-xs">
                      <thead><tr className="border-b border-border text-left">{["", "Vehicle", "V5C", "PHV", "MOT", "Insurance"].map((head) => <th key={head} className="py-1 pr-2">{head}</th>)}</tr></thead>
                      <tbody>
                        <tr>{["Registration", ...(["declared", "v5c", "phv", "mot", "insurance"] as const).map((key) => record.v5cReview!.comparison!.registration[key])].map((cell, i) => <td key={i} className="py-1 pr-2">{cell || "—"}</td>)}</tr>
                        <tr>{["Make", ...(["declared", "v5c", "phv", "mot"] as const).map((key) => record.v5cReview!.comparison!.make[key]), null].map((cell, i) => <td key={i} className="py-1 pr-2">{cell || "—"}</td>)}</tr>
                        <tr>{["Colour", ...(["declared", "v5c", "phv"] as const).map((key) => record.v5cReview!.comparison!.colour[key]), null, null].map((cell, i) => <td key={i} className="py-1 pr-2">{cell || "—"}</td>)}</tr>
                      </tbody>
                    </table>
                  </div>
                  {record.v5cReview.keeperDiffers ? <p className="mt-2 text-xs text-muted-foreground">The registered keeper is not the driver. This alone is not a failure.</p> : null}
                </details>
              ) : null}

              {history ? (
                <section className="rounded-md border border-border p-3 text-xs">
                  <div className="mb-2 flex justify-between"><p className="text-sm font-medium">History</p><button type="button" className="underline" onClick={() => setHistory(null)}>Hide</button></div>
                  {history.length === 0 ? <p className="text-muted-foreground">No changes recorded.</p> : (
                    <ul className="space-y-1">{history.map((row) => <li key={row.id} className="break-words"><span className="text-muted-foreground">{formatUkDateTime(row.created_at)}</span> {historyText(row)}</li>)}</ul>
                  )}
                </section>
              ) : null}
            </div>

            <div className="space-y-2 border-t border-border bg-background px-3 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-4">
              {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
              {notice ? <p role="status" className="text-sm text-green-500">{notice}</p> : null}
              {!approved && record.fileUrl && problems.length ? <p className="text-xs text-amber-500">Before approving: {problems.join(" · ")}</p> : null}
              <div className="flex flex-wrap items-center gap-2">
                {!approved && record.fileUrl ? (
                  <Button size="sm" disabled={busy || problems.length > 0} onClick={() => void approve()}>{structured && (dirty || Object.keys(autoConfirm).length) ? "Confirm & approve" : "Approve"}</Button>
                ) : null}
                {structured && dirty ? <Button size="sm" variant={approved ? "default" : "outline"} disabled={busy} onClick={() => void run(async () => { await saveFields(draft); setNotice("Saved."); })}>Save</Button> : null}
                <Button size="sm" variant="outline" disabled={busy} onClick={() => void run(async () => advance(await saveFields(draft)))}>{dirty ? "Save & next issue" : "Next issue"}</Button>
                <Button size="sm" variant="outline" disabled={busy} onClick={() => void run(async () => { await saveFields(draft); await nextDriver(); })}>{dirty ? "Save & next driver" : "Next driver"}</Button>
                <div className="relative sm:ml-auto">
                  <Button size="sm" variant="outline" onClick={() => setMenuOpen((value) => !value)}>More</Button>
                  {menuOpen ? (
                    <div className="absolute bottom-11 right-0 z-10 w-52 rounded-md border border-border bg-card p-1 text-sm shadow-lg" onClick={() => setMenuOpen(false)}>
                      {([
                        ["Previous document", index > 0 ? () => go(queue[index - 1]) : null],
                        ["Next document", index >= 0 && index < queue.length - 1 ? () => go(queue[index + 1]) : null],
                        ["Document type", structured && record.fileUrl ? () => setClassOpen(true) : null],
                        ["Request replacement", structured && record.fileUrl ? () => setReasonFor("replace") : null],
                        ["Reject", record.fileUrl && record.status !== "rejected" ? () => setReasonFor("reject") : null],
                        ["Message driver on WhatsApp", whatsappIssues.length || !blockers.some((item) => item.owner === "Admin") ? () => setWhatsappOpen(true) : null],
                        ["History", record.documentId ? () => void openHistory() : null],
                        ["Rescan with OCR", structured && record.fileUrl ? () => void run(async () => { publish(await send(`/api/admin/drivers/${driverId}/document-compliance/ocr`, "POST", target)); setNotice("Scan complete."); }) : null],
                        ["Download", onDownload],
                        ["Replace file", onReplace],
                      ] as Array<[string, (() => void) | null | undefined]>).filter(([, action]) => action).map(([label, action]) => (
                        <button key={label} type="button" className="block w-full rounded px-2 py-1.5 text-left hover:bg-muted" onClick={action!}>{label}</button>
                      ))}
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      <WhatsAppMessageModal open={whatsappOpen} onOpenChange={setWhatsappOpen} driverName={driverName} phone={phone || payload?.phone} issues={whatsappIssues} />
    </div>,
    document.body
  );
}
