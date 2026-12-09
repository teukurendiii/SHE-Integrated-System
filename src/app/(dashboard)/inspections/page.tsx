import Link from "next/link";
import { requirePageUser } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import { getDepartmentScope } from "@/lib/department-scope";
import { listInspections } from "@/lib/queries/inspections";
import { getDepartments, getDeviceCategories } from "@/lib/queries/master";
import { PageHeader } from "@/components/ui/PageHeader";
import {
  InspectionStatusBadge,
  OverallConditionBadge,
} from "@/components/ui/StatusBadge";
import type { InspectionStatus } from "@/types";

export default async function InspectionsPage({
  searchParams,
}: {
  searchParams: Promise<{
    period?: string;
    status?: string;
    categoryId?: string;
    departmentId?: string;
    q?: string;
  }>;
}) {
  const user = await requirePageUser("inspection.view");
  const departmentScope = getDepartmentScope(user);
  const sp = await searchParams;

  const canCreate = hasPermission(user, "inspection.create");
  const canVerifyShe = hasPermission(user, "inspection.verify_she");

  const categoryId = sp.categoryId ? Number(sp.categoryId) : undefined;
  const departmentId = sp.departmentId ? Number(sp.departmentId) : undefined;
  const status = (sp.status || "") as InspectionStatus | "";

  const [pendingSheQueue, inspections, categories, departments] =
    await Promise.all([
      listInspections({
        status: "PENDING_SHE_VERIFICATION",
        departmentIds: departmentScope,
        limit: 100,
      }),
      listInspections({
        period: sp.period || undefined,
        status,
        categoryId,
        departmentId,
        departmentIds: departmentScope,
        q: sp.q || undefined,
        limit: 100,
      }),
      getDeviceCategories(),
      getDepartments(true, departmentScope),
    ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pengecekan Safety Device (Inspection)"
        description="Pencatatan hasil pengecekan PIC Departemen dan antrean konfirmasi Double Check PIC Tim SHE."
        actions={
          canCreate ? (
            <Link
              href="/inspections/new"
              className="px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold rounded border border-blue-800"
            >
              Input Pengecekan Baru
            </Link>
          ) : null
        }
      />

      {/* Antrean Double Check Khusus PIC Tim SHE */}
      <div className="bg-white border border-slate-300 rounded overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 bg-amber-50 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Antrean Double Check PIC Tim SHE ({pendingSheQueue.length})
            </h2>
            <p className="text-xs text-slate-700">
              Khusus kategori wajib double check (APAR, EYEWASH, TANDU) yang
              sudah dicek PIC Departemen dan menunggu konfirmasi ulang tim SHE.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-600">
              <tr>
                <th className="px-4 py-2.5">Periode</th>
                <th className="px-4 py-2.5">No. Unit</th>
                <th className="px-4 py-2.5">Kategori</th>
                <th className="px-4 py-2.5">Lokasi & Dept</th>
                <th className="px-4 py-2.5">Kondisi Awal</th>
                <th className="px-4 py-2.5">Dicek PIC Dept</th>
                <th className="px-4 py-2.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {pendingSheQueue.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-6 text-center text-slate-500"
                  >
                    Tidak ada antrean inspeksi yang menunggu konfirmasi SHE.
                  </td>
                </tr>
              ) : (
                pendingSheQueue.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-medium text-slate-800 whitespace-nowrap">
                      {item.inspectionPeriod}
                    </td>
                    <td className="px-4 py-2.5 font-bold text-slate-900">
                      <Link
                        href={`/devices/${item.deviceId}`}
                        className="text-blue-700 hover:underline"
                      >
                        {item.deviceCode}
                      </Link>
                    </td>
                    <td className="px-4 py-2.5 text-xs">
                      <span className="font-semibold text-slate-800">
                        {item.categoryCode}
                      </span>
                      <div className="text-slate-500">{item.deviceType}</div>
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-700">
                      {item.departmentName} - {item.locationName}
                    </td>
                    <td className="px-4 py-2.5">
                      <OverallConditionBadge condition={item.overallCondition} />
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-700">
                      <div>{item.inspectorName}</div>
                      <div className="text-slate-500">
                        {new Date(item.inspectedAt).toLocaleDateString("id-ID")}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                      <Link
                        href={`/inspections/${item.id}`}
                        className={`px-3 py-1 text-xs font-semibold rounded border ${
                          canVerifyShe
                            ? "bg-blue-700 hover:bg-blue-800 text-white border-blue-800"
                            : "bg-white hover:bg-slate-100 text-slate-800 border-slate-300"
                        }`}
                      >
                        {canVerifyShe ? "Verifikasi SHE" : "Lihat Detail"}
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Filter Riwayat Inspeksi */}
      <form
        method="GET"
        className="bg-white border border-slate-300 rounded p-4"
      >
        <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Cari No. Unit / Lokasi
            </label>
            <input
              type="text"
              name="q"
              defaultValue={sp.q ?? ""}
              placeholder="Contoh: AP-01, EW-01"
              className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded bg-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Periode (Bulan)
            </label>
            <input
              type="month"
              name="period"
              defaultValue={sp.period ?? ""}
              className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded bg-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Status Pengecekan
            </label>
            <select
              name="status"
              defaultValue={sp.status ?? ""}
              className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded bg-white"
            >
              <option value="">Semua Status</option>
              <option value="PENDING_SHE_VERIFICATION">
                Menunggu Double Check SHE
              </option>
              <option value="VERIFIED">Terverifikasi SHE</option>
              <option value="REJECTED">Ditolak - Cek Ulang</option>
              <option value="COMPLETED">Selesai (Standar)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Kategori
            </label>
            <select
              name="categoryId"
              defaultValue={sp.categoryId ?? ""}
              className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded bg-white"
            >
              <option value="">Semua Kategori</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Departemen
            </label>
            <select
              name="departmentId"
              defaultValue={sp.departmentId ?? ""}
              className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded bg-white"
            >
              <option value="">Semua Departemen</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.code} - {d.name}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="mt-3 flex items-center gap-2">
          <button
            type="submit"
            className="px-3 py-1.5 bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold rounded"
          >
            Terapkan Filter
          </button>
          <Link
            href="/inspections"
            className="px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium border border-slate-300 rounded"
          >
            Reset
          </Link>
        </div>
      </form>

      {/* Tabel Semua Riwayat Inspeksi */}
      <div className="bg-white border border-slate-300 rounded overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50">
          <h2 className="text-sm font-bold text-slate-900">
            Riwayat Pengecekan ({inspections.length})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-600">
              <tr>
                <th className="px-4 py-2.5">Periode</th>
                <th className="px-4 py-2.5">No. Unit</th>
                <th className="px-4 py-2.5">Lokasi (Snapshot)</th>
                <th className="px-4 py-2.5">Kondisi</th>
                <th className="px-4 py-2.5">Status Proses</th>
                <th className="px-4 py-2.5">PIC Dept</th>
                <th className="px-4 py-2.5">Verifikator SHE</th>
                <th className="px-4 py-2.5 text-right">Detail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {inspections.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-8 text-center text-slate-500"
                  >
                    Belum ada data pengecekan yang sesuai filter.
                  </td>
                </tr>
              ) : (
                inspections.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 text-xs font-semibold text-slate-800 whitespace-nowrap">
                      {item.inspectionPeriod}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="font-bold text-slate-900">
                        {item.deviceCode}
                      </div>
                      <div className="text-xs text-slate-500">
                        {item.categoryCode}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-700">
                      {item.departmentName} - {item.locationName}
                    </td>
                    <td className="px-4 py-2.5">
                      <OverallConditionBadge condition={item.overallCondition} />
                    </td>
                    <td className="px-4 py-2.5">
                      <InspectionStatusBadge status={item.status} />
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-700">
                      <div>{item.inspectorName}</div>
                      <div className="text-slate-500">
                        {new Date(item.inspectedAt).toLocaleDateString("id-ID")}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-700">
                      {item.requiresDoubleCheck ? (
                        item.sheVerifierName ? (
                          <div>
                            <div>{item.sheVerifierName}</div>
                            <div className="text-slate-500">
                              {item.sheVerifiedAt
                                ? new Date(
                                    item.sheVerifiedAt
                                  ).toLocaleDateString("id-ID")
                                : ""}
                            </div>
                          </div>
                        ) : (
                          <span className="text-amber-700">Belum diverifikasi</span>
                        )
                      ) : (
                        <span className="text-slate-400">Tidak wajib</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                      <Link
                        href={`/inspections/${item.id}`}
                        className="px-2.5 py-1 text-xs font-medium bg-white hover:bg-slate-100 border border-slate-300 rounded text-slate-800"
                      >
                        Detail
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
