"use client";

import { Fragment } from "react";
import { Badge } from "@/components/ui/badge";
import { fieldReviewState, sourceLabel } from "@/lib/document-intelligence/field-review-state";
import { reviewVisibleFields } from "@/lib/document-intelligence/pco-name-fields";
import type { FieldComparison } from "@/lib/document-intelligence/types";
import { formatUkDate, looksLikeIsoDate } from "@/lib/utils/uk-date";

function displayFieldValue(value: string | null | undefined) {
  if (!value) return "—";
  return looksLikeIsoDate(value) ? formatUkDate(value) : value;
}

function reviewVariant(state: string) {
  if (state === "MATCH" || state === "CONFIRMED" || state === "OFFICIALLY_VERIFIED") return "success" as const;
  if (state === "MISMATCH") return "destructive" as const;
  return "outline" as const;
}

export function FieldComparisonTable({ fields }: { fields: FieldComparison[] }) {
  const visibleFields = reviewVisibleFields(fields);
  if (visibleFields.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No structured fields for this document type.
      </p>
    );
  }

  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">
        Operational values follow official verification, then administrator confirmation, then declared evidence. OCR is a proposal only. Declared values are not administrator-confirmed.
      </p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[860px] text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
              <th className="py-2 pr-3 font-semibold">Field</th>
              <th className="py-2 pr-3 font-semibold">Operational</th>
              <th className="py-2 pr-3 font-semibold">Declared</th>
              <th className="py-2 pr-3 font-semibold">OCR</th>
              <th className="py-2 pr-3 font-semibold">Confirmed</th>
              <th className="py-2 pr-3 font-semibold">Official</th>
              <th className="py-2 pr-3 font-semibold">Source</th>
              <th className="py-2 font-semibold">Status</th>
            </tr>
          </thead>
          <tbody>
            {visibleFields.map((field, index) => {
              const previous = visibleFields[index - 1];
              const showSection = Boolean(field.section && field.section !== previous?.section);
              const state = field.reviewState || fieldReviewState(field, { notApplicable: field.notApplicable });
              return (
                <Fragment key={field.key}>
                  {showSection && (
                    <tr className="border-b border-border/60">
                      <td colSpan={8} className="pt-3 pb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        {field.section === "owner" ? "Registered keeper" : field.section === "vehicle" ? "Vehicle" : field.section}
                      </td>
                    </tr>
                  )}
                  <tr className="border-b border-border/60 align-top">
                    <td className="py-2 pr-3 font-medium">{field.label}</td>
                    <td className="py-2 pr-3">{displayFieldValue(field.operational)}</td>
                    <td className="py-2 pr-3 text-muted-foreground">{displayFieldValue(field.declared)}</td>
                    <td className="py-2 pr-3 text-muted-foreground">{displayFieldValue(field.extracted)}</td>
                    <td className="py-2 pr-3 text-muted-foreground">{displayFieldValue(field.confirmed)}</td>
                    <td className="py-2 pr-3 text-muted-foreground">{displayFieldValue(field.official)}</td>
                    <td className="py-2 pr-3 text-muted-foreground">{sourceLabel(field.operationalSource)}</td>
                    <td className="py-2">
                      <Badge variant={reviewVariant(state)} className="px-2 py-1 text-[10px]">
                        {state.replace(/_/g, " ")}
                      </Badge>
                      {field.mismatchReason ? (
                        <div className="mt-1 text-[10px] text-muted-foreground">{field.mismatchReason}</div>
                      ) : null}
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
