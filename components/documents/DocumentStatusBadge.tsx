import { Badge } from "@/components/common";
import { documentStatusLabel, documentStatusTone } from "@/lib/features/documents/document-display";

type Tone = "success" | "warning" | "error" | "neutral" | "info";

const TONES: Record<string, Tone> = {
  Approved: "success",
  "Approved / Active": "success",
  Compliant: "success",
  Ready: "success",
  Met: "success",
  OK: "success",
  "No issues": "success",
  Exempt: "info",
  "Pending Review": "warning",
  "Pending review": "warning",
  "Pending Visual Review": "warning",
  "Needs Review": "warning",
  "Needs review": "warning",
  Restricted: "warning",
  Uploaded: "warning",
  Rejected: "error",
  Expired: "error",
  Missing: "error",
  "Non-Compliant": "error",
  "Not Eligible": "error",
  "Not met": "warning",
  "Blocks jobs": "error",
};

export function statusTone(label: string | null | undefined): Tone {
  if (!label) return "neutral";
  return TONES[label] || (/conflict|to check|Check document/.test(label) ? "warning" : "neutral");
}

export function DocumentStatusBadge({
  status,
  expiryDate,
  label: explicit,
}: {
  status?: string | null;
  expiryDate?: string | null;
  label?: string | null;
}) {
  if (explicit) return <Badge variant={statusTone(explicit)} className="whitespace-nowrap">{explicit}</Badge>;
  const label = documentStatusLabel(status, expiryDate);
  return <Badge variant={TONES[label] || documentStatusTone(label)}>{label}</Badge>;
}
