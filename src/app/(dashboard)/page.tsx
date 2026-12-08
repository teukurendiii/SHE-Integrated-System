import { requirePageUser } from "@/lib/auth";
import { MonitoringReport } from "@/components/reports/MonitoringReport";
import { parseMonitoringFilters } from "@/lib/queries/reports";

export default async function DashboardHomePage({
  searchParams,
}: {
  searchParams: Promise<{
    period?: string;
    departmentId?: string;
    categoryId?: string;
  }>;
}) {
  const user = await requirePageUser("dashboard.view");
  const filters = parseMonitoringFilters(await searchParams);

  return (
    <MonitoringReport
      user={user}
      filters={filters}
      title="Dashboard Monitoring"
      description="Pantau kondisi safety device, temuan inspeksi, dan tindak lanjut SHE."
    />
  );
}
