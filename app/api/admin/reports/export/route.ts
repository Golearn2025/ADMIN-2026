import { requireComplianceStaff } from "@/lib/compliance/auth";
import { toCsv } from "@/lib/compliance/reports/csv";
import { buildReportPdf } from "@/lib/compliance/reports/pdf";
import { reportRowsAsMatrix, runReport } from "@/lib/compliance/reports/query";
import { toXlsx } from "@/lib/compliance/reports/xlsx";
import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  const staffResult = await requireComplianceStaff();
  if (!staffResult.ok) return staffResult.response;
  const { searchParams } = new URL(request.url);
  const format = searchParams.get("format") || "csv";
  const official = searchParams.get("official") === "1";

  try {
    const result = await runReport(staffResult.staff, {
      reportId: searchParams.get("reportId") || "",
      page: 1,
      pageSize: 1000,
      q: searchParams.get("q") || "",
      preset: searchParams.get("preset"),
      from: searchParams.get("from"),
      to: searchParams.get("to"),
      status: searchParams.get("status"),
      authority: searchParams.get("authority"),
    });

    const headers = official && result.officialCsv ? [...result.officialCsv.headers] : result.headers;
    const rows = official && result.officialCsv ? result.officialCsv.rows : reportRowsAsMatrix(result);
    const stamp = new Date().toISOString().slice(0, 10);
    const base = `${result.title.replace(/[^\w]+/g, "-").toLowerCase()}-${stamp}`;

    if (format === "xlsx") {
      const file = toXlsx([{ name: result.title, headers, rows }]);
      return new NextResponse(new Uint8Array(file), {
        headers: {
          "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": `attachment; filename="${base}.xlsx"`,
        },
      });
    }

    if (format === "pdf") {
      const file = await buildReportPdf({
        title: result.title,
        periodLabel: `${result.period.from || "All"} to ${result.period.to || "All"}`,
        generatedBy: staffResult.staff.userName,
        filtersLabel: searchParams.get("q") || "None",
        headers,
        rows,
      });
      return new NextResponse(new Uint8Array(file), {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="${base}.pdf"`,
        },
      });
    }

    const csv = toCsv(headers, rows);
    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${base}.csv"`,
      },
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not export report" },
      { status: 400 }
    );
  }
}
