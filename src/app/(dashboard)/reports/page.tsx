import { MonitoringReport } from "@/components/reports/MonitoringReport";
import { requirePageUser } from "@/lib/auth";
import { parseMonitoringFilters } from "@/lib/queries/reports";

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{
    period?: string;
    departmentId?: string;
    categoryId?: string;
  }>;
}) {
  const user = await requirePageUser("report.view");
  const filters = parseMonitoringFilters(await searchParams);

  return (
    <MonitoringReport
      user={user}
      filters={filters}
      title="Laporan Monitoring"
      description="Rekap kondisi safety device dan inspeksi untuk pelaporan rutin."
    />
  );
}
