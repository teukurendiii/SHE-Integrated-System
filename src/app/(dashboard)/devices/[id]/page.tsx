import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePageUser } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import { getDepartmentScope } from "@/lib/department-scope";
import { getDeviceById } from "@/lib/queries/devices";
import { listInspections } from "@/lib/queries/inspections";
import {
  getDepartments,
  getDeviceCategories,
  getLocations,
} from "@/lib/queries/master";
import { listMovements } from "@/lib/queries/movements";
import {
  InspectionStatusBadge,
  OverallConditionBadge,
} from "@/components/ui/StatusBadge";
import { DeviceForm } from "@/components/devices/DeviceForm";

export default async function DeviceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requirePageUser("device.view");
  const departmentScope = getDepartmentScope(user);
  const { id } = await params;
  const deviceId = Number(id);
  if (!Number.isInteger(deviceId) || deviceId <= 0) {
    notFound();
  }

  const [device, categories, departments, locations, movements, inspections] =
    await Promise.all([
      getDeviceById(deviceId, departmentScope),
      getDeviceCategories(false),
      getDepartments(false, departmentScope),
      getLocations(false, departmentScope),
      listMovements({ deviceId, departmentIds: departmentScope, limit: 50 }),
      listInspections({
        deviceId,
        departmentIds: departmentScope,
        limit: 20,
      }),
    ]);

  if (!device) {
    notFound();
  }

  const canUpdate = hasPermission(user, "device.update");
  const canMove = hasPermission(user, "movement.create");
  const canInspect = hasPermission(user, "inspection.create");

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div>
        <nav
          aria-label="Breadcrumb"
          className="mb-2 flex items-center gap-2 text-[10px] font-medium text-slate-500"
        >
          <Link href="/devices" className="hover:text-teal-700">
            Inventaris Perangkat
          </Link>
          <span aria-hidden="true">›</span>
          <span className="text-teal-700">Edit perangkat</span>
        </nav>
        <h1 className="text-2xl font-bold tracking-tight text-slate-800">
          Data Perangkat Keselamatan
        </h1>
        <p className="mt-1 text-xs text-slate-500">
          Perbarui identitas, lokasi, dan spesifikasi perangkat.
        </p>
      </div>

      <DeviceForm
        mode="edit"
        categories={categories}
        departments={departments}
        locations={locations}
        initialData={device}
        readOnly={!canUpdate}
      />

      {((canInspect && device.status !== "SCRAPPED") || canMove) && (
        <div className="flex flex-wrap justify-end gap-2">
          {canInspect && device.status !== "SCRAPPED" && (
            <Link
              href={`/inspections/new?deviceId=${device.id}`}
              className="rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Input Pengecekan
            </Link>
          )}
          {canMove && (
            <Link
              href="/movements"
              className="rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Catat Pergerakan / Pergantian
            </Link>
          )}
        </div>
      )}

      {(device.replacingDeviceCode || device.replacedByDeviceCode) && (
        <div className="flex flex-wrap gap-x-6 gap-y-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          {device.replacingDeviceCode && (
            <div>
              Menggantikan sementara:{" "}
              <Link
                href={`/devices/${device.replacingDeviceId}`}
                className="font-semibold underline underline-offset-2"
              >
                {device.replacingDeviceCode}
              </Link>
            </div>
          )}
          {device.replacedByDeviceCode && (
            <div>
              Digantikan oleh:{" "}
              <Link
                href={`/devices/${device.replacedByDeviceId}`}
                className="font-semibold underline underline-offset-2"
              >
                {device.replacedByDeviceCode}
              </Link>
            </div>
          )}
        </div>
      )}

      <div className="bg-white border border-slate-300 rounded overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50">
          <h2 className="text-sm font-bold text-slate-900">
            Riwayat Pergerakan Unit ({device.deviceCode})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-600">
              <tr>
                <th className="px-4 py-2.5">Tanggal</th>
                <th className="px-4 py-2.5">Aktivitas</th>
                <th className="px-4 py-2.5">Asal -&gt; Tujuan</th>
                <th className="px-4 py-2.5">Unit Terkait</th>
                <th className="px-4 py-2.5">Alasan</th>
                <th className="px-4 py-2.5">Oleh</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {movements.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-6 text-center text-slate-500"
                  >
                    Belum ada riwayat pergerakan.
                  </td>
                </tr>
              ) : (
                movements.map((m) => (
                  <tr key={m.id}>
                    <td className="px-4 py-2.5 text-xs text-slate-600 whitespace-nowrap">
                      {new Date(m.movedAt).toLocaleDateString("id-ID")}
                    </td>
                    <td className="px-4 py-2.5 text-xs font-semibold text-slate-800">
                      {m.movementType}
                      {m.replacementNature ? ` (${m.replacementNature})` : ""}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-700">
                      {m.fromLocationName || "-"} -&gt; {m.toDepartmentName} -{" "}
                      {m.toLocationName}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-700">
                      {m.relatedDeviceCode || "-"}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-700">
                      {m.reason}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-600">
                      {m.movedByName}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="bg-white border border-slate-300 rounded overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900">
            Riwayat Pengecekan Unit ({device.deviceCode})
          </h2>
          {hasPermission(user, "inspection.view") && (
            <Link
              href={`/inspections?q=${encodeURIComponent(device.deviceCode)}`}
              className="text-xs font-semibold text-blue-700 hover:underline"
            >
              Buka di Modul Inspeksi
            </Link>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-600">
              <tr>
                <th className="px-4 py-2.5">Periode</th>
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
                    colSpan={6}
                    className="px-4 py-6 text-center text-slate-500"
                  >
                    Belum ada riwayat pengecekan untuk unit ini.
                  </td>
                </tr>
              ) : (
                inspections.map((ins) => (
                  <tr key={ins.id}>
                    <td className="px-4 py-2.5 text-xs font-semibold text-slate-800 whitespace-nowrap">
                      {ins.inspectionPeriod}
                    </td>
                    <td className="px-4 py-2.5">
                      <OverallConditionBadge condition={ins.overallCondition} />
                    </td>
                    <td className="px-4 py-2.5">
                      <InspectionStatusBadge status={ins.status} />
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-700">
                      {ins.inspectorName} (
                      {new Date(ins.inspectedAt).toLocaleDateString("id-ID")})
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-700">
                      {ins.requiresDoubleCheck
                        ? ins.sheVerifierName || "Menunggu SHE"
                        : "Standar (1 Tahap)"}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <Link
                        href={`/inspections/${ins.id}`}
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
