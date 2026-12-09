import Link from "next/link";
import { requirePageUser } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import { getDepartmentScope } from "@/lib/department-scope";
import { listDevices } from "@/lib/queries/devices";
import {
  getDepartments,
  getDeviceCategories,
  getLocations,
} from "@/lib/queries/master";
import { PageHeader } from "@/components/ui/PageHeader";
import { DeviceStatusBadge } from "@/components/ui/StatusBadge";
import type { DeviceCategoryItem, DeviceListItem, DeviceStatus } from "@/types";

function formatDeviceAttributes(
  device: DeviceListItem,
  categoriesById: Map<number, DeviceCategoryItem>
): string {
  const cat = categoriesById.get(device.categoryId);
  const parts: string[] = [];

  if (cat) {
    for (const def of cat.attributes) {
      const val = device.attributes[def.attrKey];
      if (val !== undefined && val !== null && val !== "") {
        parts.push(`${def.attrLabel}: ${val}${def.unit ? ` ${def.unit}` : ""}`);
      }
    }
  }

  for (const [k, v] of Object.entries(device.attributes)) {
    if (cat?.attributes.some((a) => a.attrKey === k)) continue;
    if (v !== undefined && v !== null && v !== "") {
      parts.push(`${k}: ${v}`);
    }
  }

  return parts.length > 0 ? parts.join(", ") : "-";
}

export default async function DevicesPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    categoryId?: string;
    departmentId?: string;
    locationId?: string;
    status?: string;
    needsInspectionPeriod?: string;
  }>;
}) {
  const user = await requirePageUser("device.view");
  const sp = await searchParams;
  const departmentScope = getDepartmentScope(user);

  const categoryId = sp.categoryId ? Number(sp.categoryId) : undefined;
  const departmentId = sp.departmentId ? Number(sp.departmentId) : undefined;
  const locationId = sp.locationId ? Number(sp.locationId) : undefined;
  const status = (sp.status || "") as DeviceStatus | "";
  const missingInspectionPeriod =
    sp.needsInspectionPeriod &&
    /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.needsInspectionPeriod)
      ? sp.needsInspectionPeriod
      : undefined;

  const [devices, categories, departments, locations] = await Promise.all([
    listDevices({
      q: sp.q,
      categoryId,
      departmentId,
      departmentIds: departmentScope,
      locationId,
      status,
      missingInspectionPeriod,
    }),
    getDeviceCategories(),
    getDepartments(true, departmentScope),
    getLocations(true, departmentScope),
  ]);

  const categoriesById = new Map(categories.map((c) => [c.id, c]));
  const canCreate = hasPermission(user, "device.create");

  return (
    <div>
      <PageHeader
        title="Master Data Safety Device"
        description="Daftar perangkat keselamatan pabrik beserta spesifikasi kategori dan posisi aktual saat ini."
        actions={
          canCreate ? (
            <Link
              href="/devices/new"
              className="px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold rounded border border-blue-800"
            >
              Tambah Safety Device
            </Link>
          ) : null
        }
      />

      {missingInspectionPeriod && (
        <div className="mb-4 flex items-center justify-between rounded border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <span>
            Menampilkan unit yang belum diperiksa pada {missingInspectionPeriod}.
          </span>
          <Link href="/devices" className="font-semibold underline">
            Hapus filter
          </Link>
        </div>
      )}

      <form
        method="GET"
        className="bg-white border border-slate-300 rounded p-4 mb-5"
      >
        {missingInspectionPeriod && (
          <input
            type="hidden"
            name="needsInspectionPeriod"
            value={missingInspectionPeriod}
          />
        )}
        <div className="grid grid-cols-1 md:grid-cols-6 gap-3">
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Cari Nomor / Jenis / Lokasi
            </label>
            <input
              type="text"
              name="q"
              defaultValue={sp.q ?? ""}
              placeholder="Contoh: HY-01, Dry Chemical"
              className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded bg-white"
            />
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
              Departemen Lokasi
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

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Lokasi
            </label>
            <select
              name="locationId"
              defaultValue={sp.locationId ?? ""}
              className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded bg-white"
            >
              <option value="">Semua Lokasi</option>
              {locations.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Status
            </label>
            <select
              name="status"
              defaultValue={sp.status ?? ""}
              className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded bg-white"
            >
              <option value="">Semua Status</option>
              <option value="ACTIVE">ACTIVE</option>
              <option value="SPARE">SPARE</option>
              <option value="MAINTENANCE">MAINTENANCE</option>
              <option value="EXPIRED">EXPIRED</option>
              <option value="SCRAPPED">SCRAPPED</option>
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
            href="/devices"
            className="px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium border border-slate-300 rounded"
          >
            Reset
          </Link>
          <span className="text-xs text-slate-500 ml-auto">
            Menampilkan {devices.length} unit
          </span>
        </div>
      </form>

      <div className="bg-white border border-slate-300 rounded overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-300 text-xs uppercase text-slate-600">
              <tr>
                <th className="px-4 py-3">No. Unit</th>
                <th className="px-4 py-3">Kategori & Jenis</th>
                <th className="px-4 py-3">Atribut Spesifik</th>
                <th className="px-4 py-3">Departemen</th>
                <th className="px-4 py-3">Posisi Saat Ini</th>
                <th className="px-4 py-3">Status & Keterangan</th>
                <th className="px-4 py-3">Expired</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {devices.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-8 text-center text-slate-500"
                  >
                    Tidak ada safety device yang sesuai filter.
                  </td>
                </tr>
              ) : (
                devices.map((device) => (
                  <tr key={device.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-bold text-slate-900 whitespace-nowrap">
                      <Link
                        href={`/devices/${device.id}`}
                        className="text-blue-700 hover:underline"
                      >
                        {device.deviceCode}
                      </Link>
                      {device.isSparePool && (
                        <div className="text-[11px] font-medium text-blue-700">
                          Unit Cadangan
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-800">
                        {device.categoryCode}
                      </div>
                      <div className="text-xs text-slate-600">
                        {device.deviceType}
                        {device.categoryCode !== "EYEWASH" && device.brand
                          ? ` (${device.brand})`
                          : ""}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-700 text-xs">
                      {formatDeviceAttributes(device, categoriesById)}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">
                      {device.departmentName}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-800">
                        {device.currentDepartmentName}
                      </div>
                      <div className="text-xs text-slate-600">
                        {device.currentLocationName}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <DeviceStatusBadge status={device.status} />
                      {device.replacingDeviceCode && (
                        <div className="text-xs text-blue-800 mt-1">
                          Menggantikan sementara:{" "}
                          <span className="font-semibold">
                            {device.replacingDeviceCode}
                          </span>
                        </div>
                      )}
                      {device.replacedByDeviceCode && (
                        <div className="text-xs text-amber-800 mt-1">
                          Digantikan oleh:{" "}
                          <span className="font-semibold">
                            {device.replacedByDeviceCode}
                          </span>
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700 whitespace-nowrap">
                      {device.categoryCode === "APAR"
                        ? device.expiredAt || "-"
                        : "-"}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <Link
                        href={`/devices/${device.id}`}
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
