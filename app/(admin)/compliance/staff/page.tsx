"use client";

import { useState } from "react";
import { RegisterTable } from "@/components/compliance/register-table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatUkDate } from "@/lib/utils/uk-date";

export default function StaffRegisterPage() {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    full_name: "",
    date_of_entry: "",
    date_of_birth: "",
    dbs_certificate_number: "",
    dbs_issued_on: "",
    dbs_seen_on: "",
    accepts_bookings: true,
    dispatches_vehicles: false,
  });

  async function save() {
    await fetch("/api/admin/compliance/staff", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    window.location.reload();
  }

  return (
    <div>
      <RegisterTable
        title="Staff & DBS"
        subtitle="Only people who accept bookings or dispatch vehicles."
        endpoint="/api/admin/compliance/staff"
        emptyTitle="No staff records"
        actions={<Button onClick={() => setOpen(true)}>Add staff record</Button>}
        columns={[
          { key: "date_of_entry", header: "Date of entry", cell: (row) => formatUkDate(row.date_of_entry as string) },
          { key: "full_name", header: "Full name", cell: (row) => String(row.full_name || "—") },
          { key: "date_of_birth", header: "Date of birth", cell: (row) => formatUkDate(row.date_of_birth as string) },
          { key: "dbs_certificate_number", header: "DBS number", cell: (row) => String(row.dbs_certificate_number || "—") },
          { key: "dbs_issued_on", header: "DBS issued", cell: (row) => formatUkDate(row.dbs_issued_on as string) },
          { key: "dbs_seen_on", header: "DBS seen", cell: (row) => formatUkDate(row.dbs_seen_on as string) },
          { key: "ceased_on", header: "Ceased", cell: (row) => formatUkDate(row.ceased_on as string) },
        ]}
      />
      {open && (
        <div className="px-4 sm:px-6 md:px-8 pb-8">
          <div className="rounded-lg border border-border bg-card p-4 grid gap-3 sm:grid-cols-2">
            <div><Label>Full name</Label><Input value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} /></div>
            <div><Label>Date of entry</Label><Input type="date" value={form.date_of_entry} onChange={(e) => setForm({ ...form, date_of_entry: e.target.value })} /></div>
            <div><Label>Date of birth</Label><Input type="date" value={form.date_of_birth} onChange={(e) => setForm({ ...form, date_of_birth: e.target.value })} /></div>
            <div><Label>DBS certificate number</Label><Input value={form.dbs_certificate_number} onChange={(e) => setForm({ ...form, dbs_certificate_number: e.target.value })} /></div>
            <div><Label>DBS issue date</Label><Input type="date" value={form.dbs_issued_on} onChange={(e) => setForm({ ...form, dbs_issued_on: e.target.value })} /></div>
            <div><Label>Date DBS seen</Label><Input type="date" value={form.dbs_seen_on} onChange={(e) => setForm({ ...form, dbs_seen_on: e.target.value })} /></div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.accepts_bookings} onChange={(e) => setForm({ ...form, accepts_bookings: e.target.checked })} /> Accepts bookings</label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.dispatches_vehicles} onChange={(e) => setForm({ ...form, dispatches_vehicles: e.target.checked })} /> Dispatches vehicles</label>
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
