"use client";

import { useState } from "react";
import { RegisterTable } from "@/components/compliance/register-table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatUkDate } from "@/lib/utils/uk-date";

export default function InspectionsPage() {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ inspection_on: "", inspector_name: "", findings: "", required_actions: "", deadline_on: "" });

  async function save() {
    await fetch("/api/admin/compliance/inspections", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    window.location.reload();
  }

  return (
    <div>
      <RegisterTable
        title="Inspections"
        subtitle="Inspection history, findings and required actions."
        endpoint="/api/admin/compliance/inspections"
        emptyTitle="No inspections"
        actions={<Button onClick={() => setOpen(true)}>Add inspection</Button>}
        columns={[
          { key: "inspection_on", header: "Date", cell: (row) => formatUkDate(row.inspection_on as string) },
          { key: "inspector_name", header: "Inspector", cell: (row) => String(row.inspector_name || "—") },
          { key: "status", header: "Status", cell: (row) => String(row.status || "—") },
          { key: "deadline_on", header: "Deadline", cell: (row) => formatUkDate(row.deadline_on as string) },
          { key: "findings", header: "Findings", cell: (row) => String(row.findings || "—") },
        ]}
      />
      {open && (
        <div className="px-4 sm:px-6 md:px-8 pb-8">
          <div className="rounded-lg border border-border bg-card p-4 grid gap-3 sm:grid-cols-2">
            <div><Label>Inspection date</Label><Input type="date" value={form.inspection_on} onChange={(e) => setForm({ ...form, inspection_on: e.target.value })} /></div>
            <div><Label>Inspector name</Label><Input value={form.inspector_name} onChange={(e) => setForm({ ...form, inspector_name: e.target.value })} /></div>
            <div className="sm:col-span-2"><Label>Findings</Label><Textarea value={form.findings} onChange={(e) => setForm({ ...form, findings: e.target.value })} /></div>
            <div className="sm:col-span-2"><Label>Required actions</Label><Textarea value={form.required_actions} onChange={(e) => setForm({ ...form, required_actions: e.target.value })} /></div>
            <div><Label>Deadline</Label><Input type="date" value={form.deadline_on} onChange={(e) => setForm({ ...form, deadline_on: e.target.value })} /></div>
            <div className="sm:col-span-2 flex gap-2">
              <Button onClick={() => void save()}>Save</Button>
              <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
