import Link from "next/link";
import { PageHeader } from "@/components/ui/PageHeader";
import { getProductionPicDashboard } from "@/lib/queries/reports";
import type { DepartmentItem, SessionUser } from "@/types";

function getCurrentPeriod(): string {
  return new Date().toISOString().slice(0, 7);
}

function Metric({
  label,
  value,
}: {
  label: string;
  value: number;
}) {
  return (
    <div className="rounded border border-slate-300 bg-white p-5">
      <p className="text-sm font-medium text-slate-600">{label}</p>
      <p className="mt-2 text-3xl font-bold text-slate-900">{value}</p>
    </div>
  );
}

export async function ProductionPicDashboard({
  user,
  departments,
}: {
  user: SessionUser;
  departments: DepartmentItem[];
}) {
  const period = getCurrentPeriod();
  const metrics = await getProductionPicDashboard(user.departmentIds, period);
  const departmentNames = departments
    .filter((department) => user.departmentIds.includes(department.id))
    .map((department) => department.name);
  const needsInspectionUrl = `/devices?needsInspectionPeriod=${period}`;

  return (
    <div>
      <PageHeader
        title="Dashboard Produksi"
        description={`Ringkasan inspeksi perangkat untuk ${
          departmentNames.join(", ") || "departemen yang ditugaskan"
        }.`}
      />

      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-slate-800">
          Status inspeksi bulan {period}
        </h2>
        <Link
          href={needsInspectionUrl}
          className="text-sm font-semibold text-blue-700 hover:underline"
        >
          Lihat yang belum diperiksa
        </Link>
      </div>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Metric label="Total Safety Device" value={metrics.totalDevices} />
        <Metric label="Sudah" value={metrics.inspectedDevices} />
        <Metric label="Belum" value={metrics.uninspectedDevices} />
      </section>
    </div>
  );
}
