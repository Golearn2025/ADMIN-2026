import { writeFile } from "node:fs/promises";
import { NextRequest, NextResponse } from "next/server";
import { requireDocumentStaff } from "@/lib/auth/document-staff";
import { reextractShadowRow } from "@/lib/document-intelligence/shadow/reextract";
import { readResults, shadowPath, writeSummary } from "@/lib/document-intelligence/shadow/store";
import { buildShadowSummary } from "@/lib/document-intelligence/shadow/summary";
import { SHADOW_EXTRA_TYPES, SHADOW_STRUCTURED_TYPES } from "@/lib/document-intelligence/shadow/types";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const staff = await requireDocumentStaff();
  if (!staff.ok) return staff.response;
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "Shadow reprocessing stays in the local workspace" }, { status: 404 });
  }

  const body = (await request.json()) as { documentIds?: string[]; template?: string; documentType?: string };
  const results = await readResults();
  const selected = new Set(body.documentIds || []);
  if (!selected.size && !body.template && !body.documentType) {
    return NextResponse.json({ error: "Select documents, a template, or a document type" }, { status: 400 });
  }

  const before = results.map((row) => ({
    documentId: row.documentId,
    extractionStatus: row.extractionStatus,
    exceptions: row.exceptions.length,
  }));

  const matches = (row: (typeof results)[number]) => {
    if (selected.size) return selected.has(row.documentId);
    if (body.template && row.template !== body.template) return false;
    if (body.documentType && row.expectedDocumentType !== body.documentType) return false;
    return Boolean(body.template || body.documentType);
  };

  const refreshed = results.map((row) => (matches(row) ? reextractShadowRow(row) : row));

  await writeFile(shadowPath("results.jsonl"), refreshed.map((row) => JSON.stringify(row)).join("\n") + "\n", "utf8");
  const summary = buildShadowSummary(refreshed, {
    inventoryStructured: refreshed.filter((row) =>
      (SHADOW_STRUCTURED_TYPES as readonly string[]).includes(row.expectedDocumentType)
    ).length,
    inventoryExtras: refreshed.filter((row) => (SHADOW_EXTRA_TYPES as readonly string[]).includes(row.expectedDocumentType))
      .length,
    reextracted: true,
    extractionVersion: "2026-12-28.3c",
  });
  await writeSummary(summary);

  const changed = refreshed.filter((row, index) => {
    const previous = before[index];
    return previous && (previous.extractionStatus !== row.extractionStatus || previous.exceptions !== row.exceptions.length);
  }).length;

  return NextResponse.json({
    ok: true,
    stored: "local_shadow",
    reprocessed: results.filter(matches).length,
    changed,
  });
}
