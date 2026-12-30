"use client";

import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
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
import { FieldComparisonTable } from "./FieldComparisonTable";
import { formatUkDate } from "@/lib/utils/uk-date";
import { fieldsForDocumentType } from "@/lib/document-intelligence/field-catalog";
import { reviewVisibleFields } from "@/lib/document-intelligence/pco-name-fields";
import type { DocumentComplianceRecord } from "@/lib/document-intelligence/types";
import {
  LICENCE_AUTHORITIES,
  isKnownLicenceAuthority,
} from "@/lib/features/drivers/licence-authorities";
import {
  DRIVER_DOC_LABELS,
  VEHICLE_DOC_LABELS,
} from "@/lib/features/drivers/compliance.utils";
import { documentPreviewHref } from "@/lib/document-intelligence/preview-url";

const LABELS: Record<string, string> = {
  ...DRIVER_DOC_LABELS,
  ...VEHICLE_DOC_LABELS,
  operator_licence: "Operator licence",
};

export function DocumentDetailsPanel({
  record,
  isSaving,
  onSave,
  onConfirm,
  onScan,
  ocrEnabled,
}: {
  record: DocumentComplianceRecord;
  isSaving: boolean;
  onSave: (fields: Record<string, string | null>) => Promise<void>;
  onConfirm: () => Promise<void>;
  onScan?: () => Promise<void>;
  ocrEnabled?: boolean;
}) {
  const hiddenKeys = new Set(
    record.fields.filter((field) => field.hiddenFromReview).map((field) => field.key)
  );
  const definitions = fieldsForDocumentType(record.documentType).filter(
    (definition) => !hiddenKeys.has(definition.key)
  );
  const visibleRecordFields = reviewVisibleFields(record.fields);
  const [draft, setDraft] = useState<Record<string, string>>({});

  useEffect(() => {
    const next: Record<string, string> = {};
    for (const field of record.fields) {
      next[field.key] = field.operational || field.confirmed || field.declared || "";
    }
    setDraft(next);
  }, [record]);

  const applyExtractedToEmptyFields = () => {
    setDraft((current) => {
      const next = { ...current };
      for (const field of record.fields) {
        if (!next[field.key] && field.extracted) next[field.key] = field.extracted;
      }
      return next;
    });
  };

  const applyExtractedValues = () => {
    setDraft((current) => {
      const next = { ...current };
      for (const field of record.fields) {
        if (field.extracted) next[field.key] = field.extracted;
      }
      return next;
    });
  };

  const handleSave = async () => {
    const fields: Record<string, string | null> = {};
    for (const definition of definitions) {
      const current = record.fields.find((field) => field.key === definition.key);
      const value = draft[definition.key]?.trim() || "";
      const previous = current?.confirmed || current?.operational || current?.declared || "";
      if (value !== previous) fields[definition.key] = value || null;
    }
    if (Object.keys(fields).length === 0) return;
    await onSave(fields);
  };

  return (
    <div className="rounded-lg border border-border bg-card p-4 space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h3 className="text-base font-semibold">
            {LABELS[record.documentType] || record.documentType}
          </h3>
          <p className="text-xs text-muted-foreground">
            Declared expiry: {record.declaredExpiry ? formatUkDate(record.declaredExpiry, "Not recorded") : "Not recorded"}
            {record.status ? ` · Status: ${record.status}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge variant={record.adminConfirmed ? "success" : "outline"} className="px-2 py-1 text-[10px]">
            {record.adminConfirmed ? "Admin confirmed" : "Not confirmed"}
          </Badge>
          <Badge variant="outline" className="px-2 py-1 text-[10px]">
            Official: {record.officialStatus || "not checked"}
          </Badge>
          <Badge variant="outline" className="px-2 py-1 text-[10px]">
            Last verification: {record.lastVerificationDate || "—"}
          </Badge>
        </div>
      </div>

      {record.fileUrl && (
        <a
          href={
            documentPreviewHref({
              entityType: record.entityType,
              documentId: record.documentId,
              fileUrl: record.fileUrl,
              size: "full",
            }) ?? record.fileUrl
          }
          target="_blank"
          rel="noreferrer"
          className="text-sm text-primary underline-offset-4 hover:underline"
        >
          Open document preview
        </a>
      )}

      <FieldComparisonTable fields={visibleRecordFields} />

      <div className="grid gap-3 md:grid-cols-2">
        {definitions.map((definition, index) => (
          <div key={definition.key} className="space-y-2">
            {definition.section && definition.section !== definitions[index - 1]?.section && (
              <p className="md:col-span-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {definition.section === "owner" ? "Registered keeper" : "Vehicle"}
              </p>
            )}
            <Label htmlFor={`${record.documentType}-${record.documentId}-${definition.key}`}>
              {definition.label}
            </Label>
            {definition.kind === "authority" ? (
              <Select
                value={
                  isKnownLicenceAuthority(draft[definition.key])
                    ? draft[definition.key]
                    : draft[definition.key]
                      ? "Other"
                      : undefined
                }
                onValueChange={(value) =>
                  setDraft((current) => ({
                    ...current,
                    [definition.key]:
                      value === "Other"
                        ? isKnownLicenceAuthority(current[definition.key])
                          ? "Other"
                          : current[definition.key] || "Other"
                        : value,
                  }))
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="TfL or council" />
                </SelectTrigger>
                <SelectContent>
                  {LICENCE_AUTHORITIES.map((item) => (
                    <SelectItem key={item} value={item}>
                      {item}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : definition.kind === "boolean" ? (
              <Select
                value={draft[definition.key] || undefined}
                onValueChange={(value) =>
                  setDraft((current) => ({ ...current, [definition.key]: value }))
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Yes or no" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="yes">Yes</SelectItem>
                  <SelectItem value="no">No</SelectItem>
                </SelectContent>
              </Select>
            ) : (
              <Input
                id={`${record.documentType}-${record.documentId}-${definition.key}`}
                type={definition.kind === "date" ? "date" : "text"}
                inputMode={definition.kind === "date" ? undefined : "text"}
                autoComplete="off"
                spellCheck={false}
                value={draft[definition.key] || ""}
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    [definition.key]: event.target.value,
                  }))
                }
              />
            )}
            {definition.kind === "authority" &&
              draft[definition.key] &&
              !isKnownLicenceAuthority(draft[definition.key]) && (
                <Input
                  value={draft[definition.key] === "Other" ? "" : draft[definition.key]}
                  onChange={(event) =>
                    setDraft((current) => ({
                      ...current,
                      [definition.key]: event.target.value,
                    }))
                  }
                  placeholder="Council name"
                />
              )}
            {record.fields.find((field) => field.key === definition.key)?.extracted &&
              record.fields.find((field) => field.key === definition.key)?.extracted !==
                (draft[definition.key] || null) && (
                <button
                  type="button"
                  className="text-xs text-primary underline-offset-4 hover:underline"
                  onClick={() =>
                    setDraft((current) => ({
                      ...current,
                      [definition.key]:
                        record.fields.find((field) => field.key === definition.key)?.extracted || "",
                    }))
                  }
                >
                  Use extracted:{" "}
                  {definition.kind === "date"
                    ? formatUkDate(record.fields.find((field) => field.key === definition.key)?.extracted)
                    : record.fields.find((field) => field.key === definition.key)?.extracted}
                </button>
              )}
          </div>
        ))}
      </div>

      <p className="text-xs text-muted-foreground">
        {ocrEnabled
          ? "Scan reads the uploaded file on the server. Empty declared fields are filled from Extracted. Existing declared values stay unchanged. 98% reads confirm automatically."
          : "OCR is disabled. Extracted values stay empty."}
      </p>

      <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
        {ocrEnabled && onScan && record.fileUrl && (
          <Button type="button" variant="outline" onClick={() => void onScan()} disabled={isSaving}>
            {isSaving ? "Scanning..." : "Scan document"}
          </Button>
        )}
        {ocrEnabled && (
          <Button
            type="button"
            variant="outline"
            onClick={applyExtractedToEmptyFields}
            disabled={isSaving}
          >
            Use extracted in empty fields
          </Button>
        )}
        {ocrEnabled && (
          <Button
            type="button"
            variant="outline"
            onClick={applyExtractedValues}
            disabled={isSaving}
          >
            Use extracted values
          </Button>
        )}
        <Button
          type="button"
          variant="outline"
          onClick={() =>
            void (async () => {
              try {
                await handleSave();
                await onConfirm();
              } catch {
                // Parent save/confirm handlers already show the error.
              }
            })()
          }
          disabled={isSaving}
        >
          Confirm current operational fields
        </Button>
        <Button
          type="button"
          onClick={() =>
            void handleSave().catch(() => {
              // Parent save handler already shows the error.
            })
          }
          disabled={isSaving}
        >
          {isSaving ? "Saving..." : "Save administrator correction"}
        </Button>
      </div>
    </div>
  );
}
