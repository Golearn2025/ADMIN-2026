"use client";

import { useState } from "react";
import { RegisterTable } from "@/components/compliance/register-table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatUkDate } from "@/lib/utils/uk-date";

type Row = Record<string, unknown> & { driver_id: string };

export default function DriverRegisterPage() {
  const [authority, setAuthority] = useState("all");
  const [selected, setSelected] = useState<Row | null>(null);
  const [saving, setSaving] = useState(false);

  async function save() {
    if (!selected) return;
    setSaving(true);
    await fetch("/api/admin/compliance/drivers", {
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
        title="Driver Register"
        subtitle="Original TfL driver form fields, reused from existing driver and document records."
        endpoint="/api/admin/compliance/drivers"
        extraParams={{ authority }}
        emptyTitle="No drivers"
        onRowClick={setSelected}
        filters={
          <Select value={authority} onValueChange={setAuthority}>
            <SelectTrigger className="w-[180px]">
              <SelectValue placeholder="Authority" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All authorities</SelectItem>
              <SelectItem value="TfL">TfL</SelectItem>
              <SelectItem value="Hertsmere">Hertsmere</SelectItem>
              <SelectItem value="Castle Point">Castle Point</SelectItem>
            </SelectContent>
          </Select>
        }
        columns={[
          { key: "surname", header: "Surname", cell: (row) => String(row.surname || "—") },
          { key: "first_and_middle_names", header: "First names", cell: (row) => String(row.first_and_middle_names || "—") },
          { key: "phv_licence_number", header: "PHV licence", cell: (row) => String(row.phv_licence_number || "—") },
          { key: "phv_issuing_authority", header: "Authority", cell: (row) => String(row.phv_issuing_authority || "—") },
          { key: "call_sign", header: "Call sign", cell: (row) => String(row.call_sign || "—") },
          { key: "date_first_available", header: "Available from", cell: (row) => formatUkDate(row.date_first_available as string) },
          { key: "dvla_licence_number", header: "DVLA", cell: (row) => String(row.dvla_licence_number || "—") },
        ]}
      />
      {selected && (
        <div className="px-4 sm:px-6 md:px-8 pb-8">
          <div className="rounded-lg border border-border bg-card p-4 grid gap-3 sm:grid-cols-2">
            <div>
              <Label>Address</Label>
              <Input value={String(selected.address || "")} onChange={(e) => setSelected({ ...selected, address: e.target.value })} />
            </div>
            <div>
              <Label>Post code</Label>
              <Input value={String(selected.postcode || "")} onChange={(e) => setSelected({ ...selected, postcode: e.target.value })} />
            </div>
            <div>
              <Label>Date of birth</Label>
              <Input type="date" value={String(selected.date_of_birth || "").slice(0, 10)} onChange={(e) => setSelected({ ...selected, date_of_birth: e.target.value })} />
            </div>
            <div>
              <Label>National Insurance Number</Label>
              <Input
                value={String(selected.national_insurance_number || "")}
                onChange={(e) => setSelected({ ...selected, national_insurance_number: e.target.value })}
                autoComplete="off"
              />
              <p className="mt-1 text-xs text-muted-foreground">
                Masked in this register. Reveal the full value only for authorised operator records.
              </p>
              <Button
                type="button"
                variant="outline"
                className="mt-2"
                onClick={() => {
                  void fetch(`/api/admin/drivers/${selected.driver_id}/national-insurance?reveal=1`)
                    .then((response) => response.json())
                    .then((payload) => {
                      if (payload.national_insurance_number) {
                        setSelected({ ...selected, national_insurance_number: payload.national_insurance_number });
                      }
                    });
                }}
              >
                Reveal full number
              </Button>
            </div>
            <div>
              <Label>Call sign</Label>
              <Input value={String(selected.call_sign || "")} onChange={(e) => setSelected({ ...selected, call_sign: e.target.value })} />
            </div>
            <div>
              <Label>Date first available</Label>
              <Input type="date" value={String(selected.started_on || selected.date_first_available || "").slice(0, 10)} onChange={(e) => setSelected({ ...selected, started_on: e.target.value })} />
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
