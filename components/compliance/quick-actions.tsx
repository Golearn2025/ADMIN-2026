"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { keepPhoneInput } from "@/lib/compliance/cases";

const ACTIONS = [
  { kind: "complaint", label: "New Complaint" },
  { kind: "compliment", label: "New Compliment" },
  { kind: "lost_item", label: "Report Lost Item" },
  { kind: "found_item", label: "Register Found Item" },
  { kind: "incident", label: "Report Incident" },
] as const;

export function QuickActions({
  bookingId,
  onSaved,
}: {
  bookingId?: string;
  onSaved?: (created: Record<string, unknown>) => void;
}) {
  const [open, setOpen] = useState<(typeof ACTIONS)[number]["kind"] | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [form, setForm] = useState({
    complainant_name: "",
    complainant_phone: "",
    details: "",
    booking_id: bookingId || "",
  });

  async function submit() {
    if (!open) return;
    setSaving(true);
    setMessage(null);
    try {
      const response = await fetch("/api/admin/compliance/cases", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          case_kind: open,
          ...form,
          complainant_phone: keepPhoneInput(form.complainant_phone),
          booking_id: form.booking_id || null,
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Could not save");
      setMessage(`Saved ${payload.case?.reference || ""}`);
      setForm({ complainant_name: "", complainant_phone: "", details: "", booking_id: bookingId || "" });
      setOpen(null);
      onSaved?.(payload.case || {});
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not save");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="rounded-lg border border-border bg-card p-4 space-y-3">
      <div className="flex flex-wrap gap-2">
        {ACTIONS.map((action) => (
          <Button key={action.kind} type="button" variant="outline" size="sm" onClick={() => setOpen(action.kind)}>
            {action.label}
          </Button>
        ))}
      </div>
      {message && <p className="text-sm text-muted-foreground">{message}</p>}
      {open && (
        <form
          className="grid gap-3 sm:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <div>
            <Label htmlFor="case-name">Name</Label>
            <Input
              id="case-name"
              name="complainant_name"
              autoComplete="name"
              value={form.complainant_name}
              onChange={(e) => setForm({ ...form, complainant_name: e.target.value })}
            />
          </div>
          <div>
            <Label htmlFor="case-telephone">Telephone</Label>
            <Input
              id="case-telephone"
              name="complainant_phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder="07... or +44..."
              value={form.complainant_phone}
              onChange={(e) => setForm({ ...form, complainant_phone: keepPhoneInput(e.target.value) })}
            />
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="case-details">Details</Label>
            <Textarea
              id="case-details"
              value={form.details}
              onChange={(e) => setForm({ ...form, details: e.target.value })}
            />
          </div>
          <div className="sm:col-span-2 flex gap-2">
            <Button type="submit" disabled={saving || !form.details.trim()}>
              {saving ? "Saving..." : "Save record"}
            </Button>
            <Button type="button" variant="outline" onClick={() => setOpen(null)}>
              Cancel
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
