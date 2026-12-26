"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { PageHeader } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatUkDateTime } from "@/lib/utils/uk-date";
import { normalizeCaseStatus, statusesForKind } from "@/lib/compliance/cases";

export default function CaseDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [record, setRecord] = useState<Record<string, unknown> | null>(null);
  const [events, setEvents] = useState<Array<Record<string, unknown>>>([]);
  const [note, setNote] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const kind = String(record?.case_kind || "");
  const listHref = kind === "lost_item" || kind === "found_item"
    ? "/compliance/lost-found"
    : kind === "incident"
      ? "/compliance/incidents"
      : "/compliance/complaints";

  async function load() {
    const response = await fetch(`/api/admin/compliance/cases/${params.id}`);
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      setError(payload.error || "Failed to load case");
      return;
    }
    setRecord(payload.case);
    setEvents(payload.events || []);
    setStatus(normalizeCaseStatus(String(payload.case?.case_kind || ""), String(payload.case?.status || "")));
  }

  useEffect(() => {
    void load();
  }, [params.id]);

  async function save() {
    setSaving(true);
    setError(null);
    const response = await fetch(`/api/admin/compliance/cases/${params.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status, note }),
    });
    const payload = await response.json().catch(() => ({}));
    setSaving(false);
    if (!response.ok) {
      setError(payload.error || "Could not update");
      return;
    }
    setNote("");
    await load();
  }

  const statuses = statusesForKind(String(record?.case_kind || ""));

  return (
    <div className="space-y-6">
      <PageHeader
        title={String(record?.reference || "Case")}
        subtitle={String(record?.case_kind || "")}
        actions={
          <Button variant="outline" onClick={() => router.push(listHref)}>
            Back
          </Button>
        }
      />
      <div className="px-4 sm:px-6 md:px-8 space-y-4">
        {error && <div className="rounded-lg border border-destructive bg-destructive/10 p-4 text-sm text-destructive">{error}</div>}
        {record && (
          <div className="rounded-lg border border-border bg-card p-4 space-y-3">
            <p className="text-sm text-muted-foreground">
              Reported {formatUkDateTime(record.created_at as string)} by {String(record.created_by_name || "—")}
            </p>
            <p className="text-sm">Name: {String(record.complainant_name || "—")}</p>
            <p className="text-sm">Telephone: {String(record.complainant_phone || "—")}</p>
            <p>{String(record.details || "")}</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label>Status</Label>
                <Select value={status} onValueChange={setStatus}>
                  <SelectTrigger>
                    <SelectValue placeholder="Status" />
                  </SelectTrigger>
                  <SelectContent>
                    {statuses.map((item) => (
                      <SelectItem key={item} value={item}>{item}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Note</Label>
                <Textarea value={note} onChange={(e) => setNote(e.target.value)} />
              </div>
            </div>
            <Button onClick={() => void save()} disabled={saving || !status}>
              {saving ? "Saving..." : "Save update"}
            </Button>
          </div>
        )}
        <div className="rounded-lg border border-border bg-card p-4 space-y-2">
          <h2 className="font-semibold">History</h2>
          {events.map((event) => (
            <div key={String(event.id)} className="text-sm border-b border-border/60 py-2">
              {formatUkDateTime(event.created_at as string)} · {String(event.actor_name || "Admin")} · {String(event.from_status || "—")} → {String(event.to_status || "—")} · {String(event.note || event.event_type)}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
