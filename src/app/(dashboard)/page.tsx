import { requirePageUser } from "@/lib/auth";
import { MonitoringReport } from "@/components/reports/MonitoringReport";
import { parseMonitoringFilters } from "@/lib/queries/reports";
import { ProductionPicDashboard } from "@/components/reports/ProductionPicDashboard";
import { getDepartments } from "@/lib/queries/master";
import { isProductionPicRole } from "@/lib/department-scope";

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
  if (isProductionPicRole(user.roleCode)) {
    const departments = await getDepartments(false, user.departmentIds);
    return <ProductionPicDashboard user={user} departments={departments} />;
  }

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
