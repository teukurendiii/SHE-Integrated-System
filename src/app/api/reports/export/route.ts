import { NextRequest, NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth";
import {
  canAccessDepartment,
  getDepartmentScope,
} from "@/lib/department-scope";
import { getMonitoringReport, parseMonitoringFilters } from "@/lib/queries/reports";

function escapeCsv(value: string | number): string {
  let text = String(value);
  if (/^[\t\r\n ]*[=+\-@]/.test(text)) {
    text = `'${text}`;
  }
  return `"${text.replace(/"/g, '""')}"`;
}

export async function GET(request: NextRequest) {
  const auth = await requireApiUser("report.export");
  if ("error" in auth) return auth.error;

  const params = request.nextUrl.searchParams;
  const filters = parseMonitoringFilters({
    period: params.get("period") ?? undefined,
    departmentId: params.get("departmentId") ?? undefined,
    categoryId: params.get("categoryId") ?? undefined,
  });
  const departmentScope = getDepartmentScope(auth.user);
  if (
    filters.departmentId &&
    departmentScope !== undefined &&
    !canAccessDepartment(auth.user, filters.departmentId)
  ) {
    return NextResponse.json(
      { error: "Anda tidak memiliki akses ke departemen tersebut." },
      { status: 403 }
    );
  }
  const report = await getMonitoringReport(filters, departmentScope);
  const rows = [
    [
      "Periode",
      "Departemen",
      "Lokasi",
      "Total Unit",
      "Temuan",
      "Menunggu Double Check SHE",
      "Expired",
      "Pengganti Sementara Aktif",
      "APAR Free",
    ],
    ...report.locations.map((location) => [
      filters.period,
      location.departmentName,
      location.locationName,
      location.total,
      location.findings,
      location.pending,
      location.expired,
      location.temporaryReplacement,
      location.aparFree,
    ]),
  ];
  const csv = rows.map((row) => row.map(escapeCsv).join(",")).join("\r\n");

  return new NextResponse(`\uFEFF${csv}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="she-monitoring-${filters.period}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
