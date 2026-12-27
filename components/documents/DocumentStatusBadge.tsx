import { Badge } from "@/components/common";
import { documentStatusLabel, documentStatusTone } from "@/lib/features/documents/document-display";

export function DocumentStatusBadge({
  status,
  expiryDate,
}: {
  status?: string | null;
  expiryDate?: string | null;
}) {
  const label = documentStatusLabel(status, expiryDate);
  return <Badge variant={documentStatusTone(label)}>{label}</Badge>;
}
