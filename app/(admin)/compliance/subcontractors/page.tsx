"use client";

import { useEffect, useState } from "react";
import { PageHeader } from "@/components/common";
import { DataTableShell } from "@/components/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatUkDate } from "@/lib/utils/uk-date";

export default function SubcontractorsPage() {
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [bookings, setBookings] = useState<Array<Record<string, unknown>>>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [searchValue, setSearchValue] = useState("");
  const [form, setForm] = useState({ company_name: "", operator_licence_number: "", issuing_authority: "", licence_expiry: "" });

  async function load() {
    const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize), q: searchValue });
    const response = await fetch(`/api/admin/compliance/subcontractors?${params}`);
    const payload = await response.json();
    setRows(payload.rows || []);
    setBookings(payload.bookings || []);
    setTotal(payload.total || 0);
  }

  useEffect(() => {
    void load();
  }, [page, pageSize, searchValue]);

  async function save() {
    await fetch("/api/admin/compliance/subcontractors", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    setForm({ company_name: "", operator_licence_number: "", issuing_authority: "", licence_expiry: "" });
    await load();
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Subcontractors" subtitle="Driver, vehicle and operator authorities stay separate. Subcontracted bookings remain in history." />
      <div className="px-4 sm:px-6 md:px-8 space-y-4">
        <div className="rounded-lg border border-border bg-card p-4 grid gap-3 sm:grid-cols-2">
          <div><Label>Company name</Label><Input value={form.company_name} onChange={(e) => setForm({ ...form, company_name: e.target.value })} /></div>
          <div><Label>Operator licence number</Label><Input value={form.operator_licence_number} onChange={(e) => setForm({ ...form, operator_licence_number: e.target.value })} /></div>
          <div><Label>Issuing authority</Label><Input value={form.issuing_authority} onChange={(e) => setForm({ ...form, issuing_authority: e.target.value })} /></div>
          <div><Label>Licence expiry</Label><Input type="date" value={form.licence_expiry} onChange={(e) => setForm({ ...form, licence_expiry: e.target.value })} /></div>
          <div><Button onClick={() => void save()}>Add subcontractor</Button></div>
        </div>
        <DataTableShell
          columns={[
            { key: "company_name", header: "Company", cell: (row) => String(row.company_name || "—") },
            { key: "operator_licence_number", header: "Licence", cell: (row) => String(row.operator_licence_number || "—") },
            { key: "issuing_authority", header: "Authority", cell: (row) => String(row.issuing_authority || "—") },
            { key: "licence_expiry", header: "Expiry", cell: (row) => formatUkDate(row.licence_expiry as string) },
          ]}
          rows={rows}
          totalRows={total}
          searchValue={searchValue}
          onSearchChange={setSearchValue}
          page={page}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
          emptyTitle="No subcontractors"
        />
        <DataTableShell
          columns={[
            { key: "booking_reference", header: "Booking", cell: (row) => String(row.booking_reference || "—") },
            { key: "direction", header: "Direction", cell: (row) => String(row.direction || "—") },
            { key: "fulfilling_driver_name", header: "Driver", cell: (row) => String(row.fulfilling_driver_name || "—") },
            { key: "fulfilling_vehicle_registration", header: "Vehicle", cell: (row) => String(row.fulfilling_vehicle_registration || "—") },
          ]}
          rows={bookings}
          totalRows={bookings.length}
          page={1}
          pageSize={20}
          emptyTitle="No subcontracted bookings"
        />
      </div>
    </div>
  );
}
