"use client";

import { useState } from "react";
import { RegisterTable } from "@/components/compliance/register-table";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatUkDate } from "@/lib/utils/uk-date";
import { formatMotRule } from "@/lib/compliance/mot-due";

type Row = Record<string, unknown> & { entity_type: string; driver_id?: string; vehicle_id?: string };

export default function VerificationPage() {
  const [state, setState] = useState("all");
  const [entityType, setEntityType] = useState("all");

  async function mark(row: Row, result: string) {
    await fetch("/api/admin/compliance/verifications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        entity_type: row.entity_type,
        entity_id: row.vehicle_id || row.driver_id,
        driver_id: row.driver_id || null,
        vehicle_id: row.vehicle_id || null,
        licence_number: row.licence_number || null,
        issuing_authority: row.issuing_authority || null,
        result,
        method: "manual",
      }),
    });
    window.location.reload();
  }

  return (
    <RegisterTable<Row>
      title="Licence Verification"
      subtitle="Manual checks for PHV, DVLA, MOT and insurance. Official website checks stay later."
      endpoint="/api/admin/compliance/verifications"
      extraParams={{ state, entityType }}
      emptyTitle="No verification rows"
      filters={
        <div className="flex flex-wrap gap-2">
          <Select value={entityType} onValueChange={setEntityType}>
            <SelectTrigger className="w-[160px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All types</SelectItem>
              <SelectItem value="driver_phv">Driver PHV</SelectItem>
              <SelectItem value="vehicle_phv">Vehicle PHV</SelectItem>
              <SelectItem value="dvla">DVLA</SelectItem>
              <SelectItem value="mot">MOT</SelectItem>
              <SelectItem value="insurance">Insurance</SelectItem>
            </SelectContent>
          </Select>
          <Select value={state} onValueChange={setState}>
            <SelectTrigger className="w-[200px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All states</SelectItem>
              <SelectItem value="verification_required">Verification required</SelectItem>
              <SelectItem value="expired">Expired</SelectItem>
              <SelectItem value="missing_number">Missing number</SelectItem>
              <SelectItem value="needs_date_check">Needs date check</SelectItem>
              <SelectItem value="exempt">Exempt</SelectItem>
              <SelectItem value="ok">OK</SelectItem>
            </SelectContent>
          </Select>
        </div>
      }
      columns={[
        { key: "subject_name", header: "Subject", cell: (row) => String(row.subject_name || "—") },
        { key: "entity_type", header: "Type", cell: (row) => String(row.entity_type || "—") },
        { key: "licence_number", header: "Licence", cell: (row) => String(row.licence_number || "—") },
        { key: "expiry_date", header: "Compliance due", cell: (row) => formatUkDate(row.expiry_date as string) },
        {
          key: "mot_dates",
          header: "MOT dates",
          cell: (row) =>
            row.entity_type === "mot"
              ? `Test ${formatUkDate(row.mot_test_date as string)} · Cert ${formatUkDate(row.mot_certificate_expiry as string)} · Op ${formatUkDate(row.mot_operator_due as string)}`
              : "—",
        },
        {
          key: "mot_rule",
          header: "MOT rule",
          cell: (row) => (row.entity_type === "mot" ? formatMotRule(String(row.mot_rule || "")) : "—"),
        },
        { key: "verification_state", header: "State", cell: (row) => String(row.verification_state || "—") },
        {
          key: "actions",
          header: "Check",
          cell: (row) => (
            <div className="flex gap-1">
              <Button size="sm" variant="outline" onClick={() => void mark(row, "valid")}>Valid</Button>
              <Button size="sm" variant="outline" onClick={() => void mark(row, "invalid")}>Invalid</Button>
            </div>
          ),
        },
      ]}
    />
  );
}
