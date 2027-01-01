"use client";

import { useState } from "react";
import { RegisterTable } from "@/components/compliance/register-table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatUkDate } from "@/lib/utils/uk-date";
import { formatMotRule } from "@/lib/compliance/mot-due";

type Row = Record<string, unknown> & { vehicle_id: string };

export default function VehicleRegisterPage() {
  const [selected, setSelected] = useState<Row | null>(null);
  const [saving, setSaving] = useState(false);

  async function save() {
    if (!selected) return;
    setSaving(true);
    await fetch("/api/admin/compliance/vehicles", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(selected),
    });
    setSaving(false);
    setSelected(null);
  }

  return (
    <div>
      <RegisterTable<Row>
        title="Vehicle Register"
        subtitle="Vehicle register with certificate MOT expiry, operator MOT due date and the compliance date used by the operator."
        endpoint="/api/admin/compliance/vehicles"
        emptyTitle="No vehicles"
        onRowClick={setSelected}
        columns={[
          { key: "registration_number", header: "Registration", cell: (row) => String(row.registration_number || "—") },
          { key: "make", header: "Make", cell: (row) => String(row.make || "—") },
          { key: "model", header: "Model", cell: (row) => String(row.model || "—") },
          { key: "keeper_name", header: "Keeper", cell: (row) => String(row.keeper_name || "—") },
          { key: "phv_licence_number", header: "PHV licence", cell: (row) => String(row.phv_licence_number || "—") },
          { key: "insurance_expiry", header: "Insurance expiry", cell: (row) => formatUkDate(row.insurance_expiry as string) },
          { key: "mot_test_date", header: "MOT test", cell: (row) => formatUkDate(row.mot_test_date as string) },
          { key: "mot_certificate_expiry", header: "MOT certificate", cell: (row) => formatUkDate(row.mot_certificate_expiry as string) },
          { key: "mot_operator_due", header: "MOT operator due", cell: (row) => row.mot_exempt ? "Exempt" : row.mot_operator_due ? formatUkDate(row.mot_operator_due as string) : "Pending verification" },
          { key: "mot_expiry", header: "MOT compliance due", cell: (row) => row.mot_exempt ? "Exempt" : row.mot_operator_due ? formatUkDate((row.mot_expiry as string) || (row.mot_operator_due as string)) : "Pending verification" },
          { key: "mot_rule", header: "MOT rule", cell: (row) => formatMotRule(String(row.mot_rule || "")) },
        ]}
      />
      {selected && (
        <div className="px-4 sm:px-6 md:px-8 pb-8">
          <div className="rounded-lg border border-border bg-card p-4 grid gap-3 sm:grid-cols-2">
            <div>
              <Label>Colour</Label>
              <Input value={String(selected.colour || "")} onChange={(e) => setSelected({ ...selected, colour: e.target.value })} />
            </div>
            <div>
              <Label>Registered keeper name</Label>
              <Input value={String(selected.keeper_name || "")} onChange={(e) => setSelected({ ...selected, keeper_name: e.target.value })} />
            </div>
            <div className="sm:col-span-2">
              <Label>Registered keeper address</Label>
              <Input value={String(selected.keeper_address || "")} onChange={(e) => setSelected({ ...selected, keeper_address: e.target.value })} />
            </div>
            <div>
              <Label>Start date</Label>
              <Input type="date" value={String(selected.started_on || selected.start_date || "").slice(0, 10)} onChange={(e) => setSelected({ ...selected, started_on: e.target.value })} />
            </div>
            <div>
              <Label>Vehicle ceased date</Label>
              <Input type="date" value={String(selected.ceased_on || selected.vehicle_ceased_date || "").slice(0, 10)} onChange={(e) => setSelected({ ...selected, ceased_on: e.target.value })} />
            </div>
            <div className="sm:col-span-2 flex gap-2">
              <Button onClick={() => void save()} disabled={saving}>{saving ? "Saving..." : "Save register fields"}</Button>
              <Button variant="outline" onClick={() => setSelected(null)}>Close</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
