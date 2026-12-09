import { PageHeader } from "@/components/ui/PageHeader";
import { ReportActions } from "@/components/reports/ReportActions";
import { getMonitoringReport, type MonitoringFilters } from "@/lib/queries/reports";
import { getDepartmentScope } from "@/lib/department-scope";
import type { SessionUser } from "@/types";

function buildFilterUrl(filters: MonitoringFilters): string {
  const params = new URLSearchParams({ period: filters.period });
  if (filters.departmentId) {
    params.set("departmentId", String(filters.departmentId));
  }
  if (filters.categoryId) {
    params.set("categoryId", String(filters.categoryId));
  }
  return `?${params.toString()}`;
}

function MetricCard({
  label,
  value,
  tone = "slate",
}: {
  label: string;
  value: number;
  tone?: "slate" | "amber" | "red" | "blue" | "green";
}) {
  const tones = {
    slate: "text-slate-900",
    amber: "text-amber-800",
    red: "text-red-800",
    blue: "text-blue-800",
    green: "text-emerald-800",
  };

  return (
    <div className="bg-white border border-slate-300 rounded p-4">
      <div className="text-xs font-semibold uppercase text-slate-500">{label}</div>
      <div className={`mt-1 text-2xl font-bold ${tones[tone]}`}>{value}</div>
    </div>
  );
}

export async function MonitoringReport({
  user,
  filters,
  title,
  description,
}: {
  user: SessionUser;
  filters: MonitoringFilters;
  title: string;
  description: string;
}) {
  const departmentIds = getDepartmentScope(user);
  const report = await getMonitoringReport(filters, departmentIds);
  const csvUrl = user.isSuperUser || user.permissions.includes("report.export")
    ? `/api/reports/export${buildFilterUrl(filters)}`
    : null;

  return (
    <div>
      <PageHeader
        title={title}
        description={description}
        actions={<ReportActions csvUrl={csvUrl} />}
      />

      <section className="mb-5 rounded border border-slate-300 bg-white p-4 print-hidden">
        <form method="GET" action={title === "Dashboard Monitoring" ? "/" : "/reports"}>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
            <div>
              <label htmlFor="period" className="mb-1 block text-xs font-semibold text-slate-600">
                Periode Inspeksi
              </label>
              <input
                id="period"
                name="period"
                type="month"
                defaultValue={filters.period}
                className="w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="departmentId" className="mb-1 block text-xs font-semibold text-slate-600">
                Departemen
              </label>
              <select
                id="departmentId"
                name="departmentId"
                defaultValue={filters.departmentId ?? ""}
                className="w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">Semua Departemen</option>
                {report.departments.map((department) => (
                  <option key={department.id} value={department.id}>
                    {department.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="categoryId" className="mb-1 block text-xs font-semibold text-slate-600">
                Kategori
              </label>
              <select
                id="categoryId"
                name="categoryId"
                defaultValue={filters.categoryId ?? ""}
                className="w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">Semua Kategori</option>
                {report.categoryOptions.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.code} - {category.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-end gap-2">
              <button
                type="submit"
                className="rounded border border-blue-800 bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"
              >
                Terapkan
              </button>
              <a
                href={title === "Dashboard Monitoring" ? "/" : "/reports"}
                className="rounded border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Reset
              </a>
            </div>
          </div>
        </form>
      </section>

      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-sm font-bold text-slate-900">Ringkasan Perangkat</h2>
        <p className="text-xs text-slate-500">Periode inspeksi: {filters.period}</p>
      </div>
      <section className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
        <MetricCard label="Total Perangkat" value={report.summary.total} />
        <MetricCard label="Perlu Perhatian" value={report.summary.needsAttention} tone="amber" />
        <MetricCard label="Kondisi Kritis" value={report.summary.critical} tone="red" />
        <MetricCard label="Expired" value={report.summary.expired} tone="red" />
        <MetricCard label="Menunggu Double Check SHE" value={report.summary.awaitingSheDoubleCheck} tone="amber" />
        <MetricCard label="Pengganti Sementara Aktif" value={report.summary.temporaryReplacement} tone="blue" />
        <MetricCard label="APAR Free" value={report.summary.aparFree} tone="green" />
      </section>

      <section className="mb-6">
        <h2 className="mb-2 text-sm font-bold text-slate-900">Perangkat per Kategori</h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {report.categories.map((category) => (
            <div key={category.code} className="rounded border border-slate-300 bg-white p-3">
              <div className="text-xs font-semibold uppercase text-slate-500">{category.code}</div>
              <div className="mt-1 text-xl font-bold text-slate-900">{category.total}</div>
              {category.code === "HYDRANT" && (
                <div className="mt-1 text-xs text-slate-600">
                  Indoor {category.indoor} / Outdoor {category.outdoor}
                </div>
              )}
              {category.code === "APAR" && (
                <div className="mt-1 text-xs text-slate-600">
                  {category.name}
                </div>
              )}
            </div>
          ))}
          {report.categories.length === 0 && (
            <p className="col-span-full rounded border border-slate-300 bg-white p-4 text-sm text-slate-500">
              Belum ada kategori perangkat aktif.
            </p>
          )}
        </div>
      </section>

      <section className="overflow-hidden rounded border border-slate-300 bg-white">
        <div className="border-b border-slate-200 px-4 py-3">
          <h2 className="text-sm font-bold text-slate-900">
            Ringkasan Monitoring per Departemen dan Lokasi
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Temuan mencakup kondisi inspeksi selain baik atau item checklist tidak sesuai pada periode terpilih.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-300 bg-slate-50 text-xs uppercase text-slate-600">
              <tr>
                <th className="px-4 py-3">Departemen</th>
                <th className="px-4 py-3">Lokasi</th>
                <th className="px-4 py-3 text-right">Unit</th>
                <th className="px-4 py-3 text-right">Temuan</th>
                <th className="px-4 py-3 text-right">Menunggu SHE</th>
                <th className="px-4 py-3 text-right">Expired</th>
                <th className="px-4 py-3 text-right">Pengganti Sementara</th>
                <th className="px-4 py-3 text-right">APAR Free</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {report.locations.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                    Tidak ada perangkat yang sesuai dengan filter.
                  </td>
                </tr>
              ) : (
                report.locations.map((location) => (
                  <tr
                    key={`${location.departmentId}-${location.locationId}`}
                    className={location.findings > 0 || location.pending > 0 ? "bg-amber-50/60" : ""}
                  >
                    <td className="px-4 py-3 font-medium text-slate-800">{location.departmentName}</td>
                    <td className="px-4 py-3 text-slate-700">{location.locationName}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{location.total}</td>
                    <td className={`px-4 py-3 text-right tabular-nums ${location.findings > 0 ? "font-semibold text-red-700" : ""}`}>
                      {location.findings}
                    </td>
                    <td className={`px-4 py-3 text-right tabular-nums ${location.pending > 0 ? "font-semibold text-amber-800" : ""}`}>
                      {location.pending}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">{location.expired}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{location.temporaryReplacement}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{location.aparFree}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
