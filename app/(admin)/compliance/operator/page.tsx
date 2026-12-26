"use client";

import { useEffect, useState } from "react";
import { PageHeader } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Item = { item_key: string; title: string; status: string; evidence_note?: string | null };

export default function OperatorCompliancePage() {
  const [rows, setRows] = useState<Item[]>([]);

  async function load() {
    const response = await fetch("/api/admin/compliance/operator");
    const payload = await response.json();
    setRows(payload.rows || []);
  }

  useEffect(() => {
    void load();
  }, []);

  async function save(item: Item) {
    await fetch("/api/admin/compliance/operator", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(item),
    });
    await load();
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Operator Compliance" subtitle="Good operator record practice checklist." />
      <div className="px-4 sm:px-6 md:px-8 space-y-3">
        {rows.map((item) => (
          <div key={item.item_key} className="rounded-lg border border-border bg-card p-4 grid gap-3 md:grid-cols-[1fr_180px_1fr_auto] items-center">
            <div className="font-medium">{item.title}</div>
            <select
              className="h-9 rounded-md border border-input bg-transparent px-3 text-sm"
              value={item.status}
              onChange={(e) => setRows(rows.map((row) => row.item_key === item.item_key ? { ...row, status: e.target.value } : row))}
            >
              <option value="not_checked">Not checked</option>
              <option value="compliant">Compliant</option>
              <option value="action_needed">Action needed</option>
              <option value="not_applicable">Not applicable</option>
            </select>
            <Input
              value={item.evidence_note || ""}
              onChange={(e) => setRows(rows.map((row) => row.item_key === item.item_key ? { ...row, evidence_note: e.target.value } : row))}
              placeholder="Evidence note"
            />
            <Button variant="outline" onClick={() => void save(item)}>Save</Button>
          </div>
        ))}
      </div>
    </div>
  );
}
