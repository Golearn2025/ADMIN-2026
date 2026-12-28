"use client";

import { Fragment } from "react";
import { Badge } from "@/components/ui/badge";
import type { FieldComparison } from "@/lib/document-intelligence/types";
import { formatUkDate, looksLikeIsoDate } from "@/lib/utils/uk-date";

function displayFieldValue(value: string | null) {
  if (!value) return "—";
  return looksLikeIsoDate(value) ? formatUkDate(value) : value;
}

function matchVariant(status: FieldComparison["matchStatus"]) {
  if (status === "match" || status === "accepted") return "success" as const;
  if (status === "mismatch") return "destructive" as const;
  return "outline" as const;
}

function matchLabel(status: FieldComparison["matchStatus"], extracted: string | null) {
  if (status === "match") return "Match";
  if (status === "accepted") return "Confirmed";
  if (status === "mismatch") return "Different";
  if (status === "missing") return "Extracted";
  return extracted ? "Not checked" : "Unreadable";
}

export function FieldComparisonTable({ fields }: { fields: FieldComparison[] }) {
  if (fields.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No structured fields for this document type.
      </p>
    );
  }

  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">
        Declared is what you saved. Extracted is what OCR read. After Save or Confirm, Confirmed keeps your value and the field shows Confirmed even if OCR read something else. Match compares Declared with Extracted. Issuing authority is compared as TfL or council. OCR missing means the scan did not read that field, so there is nothing to match.
      </p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
              <th className="py-2 pr-3 font-semibold">Field</th>
              <th className="py-2 pr-3 font-semibold">Declared</th>
              <th className="py-2 pr-3 font-semibold">Extracted</th>
              <th className="py-2 pr-3 font-semibold">Confirmed</th>
              <th className="py-2 pr-3 font-semibold">Operational</th>
              <th className="py-2 font-semibold">Match</th>
            </tr>
          </thead>
          <tbody>
            {fields.map((field, index) => {
              const previous = fields[index - 1];
              const showSection = Boolean(field.section && field.section !== previous?.section);
              return (
                <Fragment key={field.key}>
                  {showSection && (
                    <tr className="border-b border-border/60">
                      <td colSpan={6} className="pt-3 pb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        {field.section === "owner" ? "Registered keeper" : "Vehicle"}
                      </td>
                    </tr>
                  )}
                  <tr className="border-b border-border/60 align-top">
                    <td className="py-2 pr-3 font-medium">{field.label}</td>
                    <td className="py-2 pr-3 text-muted-foreground">{displayFieldValue(field.declared)}</td>
                    <td className="py-2 pr-3 text-muted-foreground">{displayFieldValue(field.extracted)}</td>
                    <td className="py-2 pr-3 text-muted-foreground">{displayFieldValue(field.confirmed)}</td>
                    <td className="py-2 pr-3 text-muted-foreground">{displayFieldValue(field.operational ?? field.confirmed ?? field.declared ?? null)}</td>
                    <td className="py-2">
                      <Badge variant={matchVariant(field.matchStatus)} className="px-2 py-1 text-[10px]">
                        {matchLabel(field.matchStatus, field.extracted)}
                      </Badge>
                    </td>
                  </tr>
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
