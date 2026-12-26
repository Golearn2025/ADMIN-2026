"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { RegisterTable } from "@/components/compliance/register-table";
import { QuickActions } from "@/components/compliance/quick-actions";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatUkDateTime } from "@/lib/utils/uk-date";
import { normalizeCaseStatus, statusesForKind } from "@/lib/compliance/cases";

type CaseRow = Record<string, unknown>;

function CaseStatusSelect({
  row,
  onChanged,
}: {
  row: CaseRow;
  onChanged: () => void;
}) {
  const kind = String(row.case_kind || "");
  const statuses = statusesForKind(kind);
  const current = normalizeCaseStatus(kind, String(row.status || statuses[0] || ""));
  const [saving, setSaving] = useState(false);

  async function changeStatus(status: string) {
    if (status === current || saving) return;
    setSaving(true);
    try {
      const response = await fetch(`/api/admin/compliance/cases/${String(row.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, note: `Status changed to ${status}` }),
      });
      if (response.ok) onChanged();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div data-row-action="true" onClick={(event) => event.stopPropagation()}>
      <Select value={current} onValueChange={(value) => void changeStatus(value)} disabled={saving}>
        <SelectTrigger className="h-8 w-[190px]">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {statuses.map((item) => (
            <SelectItem key={item} value={item}>{item}</SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

export function CasesPage({
  title,
  subtitle,
  kinds,
  statuses,
}: {
  title: string;
  subtitle: string;
  kinds: string;
  statuses: string[];
}) {
  const router = useRouter();
  const [status, setStatus] = useState("all");
  const [refreshKey, setRefreshKey] = useState(0);

  function refreshList() {
    setRefreshKey((value) => value + 1);
  }

  return (
    <div className="space-y-4">
      <div className="px-4 sm:px-6 md:px-8 pt-4">
        <QuickActions
          onSaved={() => {
            setStatus("all");
            refreshList();
          }}
        />
      </div>
      <RegisterTable
        title={title}
        subtitle={subtitle}
        endpoint="/api/admin/compliance/cases"
        extraParams={{ kinds, status }}
        refreshKey={refreshKey}
        emptyTitle="No cases"
        onRowClick={(row) => router.push(`/compliance/cases/${String(row.id)}`)}
        filters={
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger className="w-[200px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              {statuses.map((item) => (
                <SelectItem key={item} value={item}>{item}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
        columns={[
          { key: "reference", header: "Reference", cell: (row) => String(row.reference || "—") },
          { key: "case_kind", header: "Type", cell: (row) => String(row.case_kind || "—") },
          {
            key: "status",
            header: "Status",
            cell: (row) => <CaseStatusSelect row={row} onChanged={refreshList} />,
          },
          { key: "created_at", header: "Reported", cell: (row) => formatUkDateTime(row.created_at as string) },
          { key: "complainant_name", header: "Name", cell: (row) => String(row.complainant_name || "—") },
          { key: "complainant_phone", header: "Telephone", cell: (row) => String(row.complainant_phone || "—") },
          { key: "booking_reference", header: "Booking", cell: (row) => String(row.booking_reference || "—") },
          { key: "created_by_name", header: "Created by", cell: (row) => String(row.created_by_name || "—") },
        ]}
      />
    </div>
  );
}
