"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type {
  DeviceListItem,
  DeviceMovementItem,
  DeviceStatus,
  LocationItem,
} from "@/types";
import type { ActiveReplacementItem } from "@/lib/queries/movements";
import { DeviceStatusBadge } from "@/components/ui/StatusBadge";

interface MovementManagerProps {
  devices: DeviceListItem[];
  locations: LocationItem[];
  movements: DeviceMovementItem[];
  activeReplacements: ActiveReplacementItem[];
  canCreate: boolean;
}

const MOVEMENT_TYPE_LABEL: Record<string, string> = {
  INITIAL_PLACEMENT: "Registrasi Awal",
  RELOCATION: "Pindah Lokasi",
  PULL_FOR_MAINTENANCE: "Ditarik (Expired / Perbaikan)",
  TEMP_REPLACEMENT_IN: "Masuk Pengganti Sementara",
  PERMANENT_REPLACEMENT_IN: "Masuk Pengganti Permanen",
  RETURN_TO_SERVICE: "Kembali Terpasang",
  RETURN_TO_SPARE: "Kembali ke Cadangan",
  SCRAP: "Afkir / Nonaktif",
};

function todayInputValue(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function MovementManager({
  devices,
  locations,
  movements,
  activeReplacements,
  canCreate,
}: MovementManagerProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<"REPLACE" | "RELOCATE">("REPLACE");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Kandidat unit untuk form REPLACE
  const activeOperationalDevices = devices.filter(
    (d) =>
      (d.status === "ACTIVE" || d.status === "EXPIRED") &&
      !d.replacingDeviceId &&
      !d.replacedByDeviceId
  );
  const spareDevices = devices.filter(
    (d) => d.status === "SPARE" && !d.replacingDeviceId
  );
  const storageOrVendorLocations = locations.filter(
    (l) => l.locationType === "STORAGE" || l.locationType === "VENDOR"
  );

  // State form REPLACE
  const [oldDeviceId, setOldDeviceId] = useState<number>(
    activeOperationalDevices[0]?.id ?? 0
  );
  const [targetLocationId, setTargetLocationId] = useState<number>(
    storageOrVendorLocations[0]?.id ?? locations[0]?.id ?? 0
  );
  const [oldDeviceNewStatus, setOldDeviceNewStatus] = useState<
    "EXPIRED" | "MAINTENANCE" | "SCRAPPED"
  >("MAINTENANCE");
  const [replacementDeviceId, setReplacementDeviceId] = useState<string>(
    spareDevices[0] ? String(spareDevices[0].id) : ""
  );
  const [replacementNature, setReplacementNature] = useState<
    "TEMPORARY" | "PERMANENT"
  >("TEMPORARY");
  const [replaceMovedAt, setReplaceMovedAt] = useState<string>(todayInputValue());
  const [replaceReason, setReplaceReason] = useState<string>("");

  // State form RELOCATE
  const [relocateDeviceId, setRelocateDeviceId] = useState<number>(
    devices[0]?.id ?? 0
  );
  const [relocateTargetLocationId, setRelocateTargetLocationId] = useState<number>(
    locations[0]?.id ?? 0
  );
  const [updateHomeLocation, setUpdateHomeLocation] = useState<boolean>(true);
  const [relocateStatus, setRelocateStatus] = useState<string>("");
  const [relocateMovedAt, setRelocateMovedAt] = useState<string>(
    todayInputValue()
  );
  const [relocateReason, setRelocateReason] = useState<string>("");

  // State modal/panel RESTORE
  const [restoringItem, setRestoringItem] =
    useState<ActiveReplacementItem | null>(null);
  const [restoreExpiredAt, setRestoreExpiredAt] = useState<string>("");
  const [restoreReason, setRestoreReason] = useState<string>(
    "Unit asli selesai refill / perbaikan dan dipasang kembali"
  );

  async function handleReplaceSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/movements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actionType: "REPLACE",
          oldDeviceId,
          targetLocationId,
          oldDeviceNewStatus,
          replacementDeviceId: replacementDeviceId
            ? Number(replacementDeviceId)
            : null,
          replacementNature,
          movedAt: replaceMovedAt,
          reason: replaceReason,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Gagal mencatat pergantian unit");
        return;
      }
      setReplaceReason("");
      setSuccess("Pergerakan dan pergantian unit berhasil dicatat.");
      router.refresh();
    } catch {
      setError("Terjadi kesalahan koneksi saat menyimpan");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRelocateSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/movements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actionType: "RELOCATE",
          deviceId: relocateDeviceId,
          targetLocationId: relocateTargetLocationId,
          updateHomeLocation,
          newStatus: (relocateStatus || undefined) as DeviceStatus | undefined,
          movedAt: relocateMovedAt,
          reason: relocateReason,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Gagal memindahkan lokasi unit");
        return;
      }
      setRelocateReason("");
      setSuccess("Perpindahan lokasi unit berhasil dicatat.");
      router.refresh();
    } catch {
      setError("Terjadi kesalahan koneksi saat menyimpan");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRestoreSubmit(e: FormEvent) {
    e.preventDefault();
    if (!restoringItem) return;
    setError(null);
    setSuccess(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/movements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actionType: "RESTORE",
          originalDeviceId: restoringItem.oldDeviceId,
          newExpiredAt: restoreExpiredAt || null,
          reason: restoreReason,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Gagal mengembalikan unit");
        return;
      }
      setRestoringItem(null);
      setRestoreExpiredAt("");
      setSuccess(
        `Unit ${restoringItem.oldDeviceCode} dikembalikan ke posisi awal dan ${restoringItem.spareDeviceCode} kembali menjadi SPARE.`
      );
      router.refresh();
    } catch {
      setError("Terjadi kesalahan koneksi saat memproses pengembalian");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      {error && (
        <div className="p-3 bg-red-50 border border-red-300 text-red-800 text-sm rounded">
          {error}
        </div>
      )}
      {success && (
        <div className="p-3 bg-emerald-50 border border-emerald-300 text-emerald-800 text-sm rounded">
          {success}
        </div>
      )}

      {canCreate && (
        <div className="bg-white border border-slate-300 rounded">
          <div className="flex border-b border-slate-200 bg-slate-50">
            <button
              type="button"
              onClick={() => setActiveTab("REPLACE")}
              className={`px-4 py-3 text-sm font-semibold border-r border-slate-200 ${
                activeTab === "REPLACE"
                  ? "bg-white text-blue-700 border-b-2 border-b-blue-700"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Penarikan & Pergantian Unit (Cadangan / Permanen)
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("RELOCATE")}
              className={`px-4 py-3 text-sm font-semibold border-r border-slate-200 ${
                activeTab === "RELOCATE"
                  ? "bg-white text-blue-700 border-b-2 border-b-blue-700"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Perpindahan Lokasi Unit Tunggal
            </button>
          </div>

          {activeTab === "REPLACE" ? (
            <form onSubmit={handleReplaceSubmit} className="p-5 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-800 mb-1">
                    Unit Lama yang Ditarik <span className="text-red-600">*</span>
                  </label>
                  <select
                    value={oldDeviceId}
                    onChange={(e) => setOldDeviceId(Number(e.target.value))}
                    required
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded bg-white"
                  >
                    <option value="">-- Pilih Unit --</option>
                    {activeOperationalDevices.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.deviceCode} ({d.categoryCode}) - {d.currentDepartmentCode}{" "}
                        / {d.currentLocationName}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-800 mb-1">
                    Lokasi Tujuan Unit Lama <span className="text-red-600">*</span>
                  </label>
                  <select
                    value={targetLocationId}
                    onChange={(e) => setTargetLocationId(Number(e.target.value))}
                    required
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded bg-white"
                  >
                    {locations.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.departmentName} - {l.name} ({l.locationType})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-800 mb-1">
                    Status Baru Unit Lama <span className="text-red-600">*</span>
                  </label>
                  <select
                    value={oldDeviceNewStatus}
                    onChange={(e) =>
                      setOldDeviceNewStatus(
                        e.target.value as "EXPIRED" | "MAINTENANCE" | "SCRAPPED"
                      )
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded bg-white"
                  >
                    <option value="MAINTENANCE">
                      MAINTENANCE (Refill / Perbaikan)
                    </option>
                    <option value="EXPIRED">EXPIRED (Menunggu Refill)</option>
                    <option value="SCRAPPED">SCRAPPED (Afkir / Rusak Permanen)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-800 mb-1">
                    Unit Pengganti (APAR Free / Cadangan)
                  </label>
                  <select
                    value={replacementDeviceId}
                    onChange={(e) => setReplacementDeviceId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded bg-white"
                  >
                    <option value="">Tidak ada pengganti (hanya ditarik)</option>
                    {spareDevices.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.deviceCode} - {d.deviceType} ({d.currentLocationName})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-800 mb-1">
                    Sifat Penggantian
                  </label>
                  <select
                    value={replacementNature}
                    onChange={(e) =>
                      setReplacementNature(
                        e.target.value as "TEMPORARY" | "PERMANENT"
                      )
                    }
                    disabled={!replacementDeviceId}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded bg-white disabled:bg-slate-100"
                  >
                    <option value="TEMPORARY">
                      SEMENTARA (Cadangan / APAR Free)
                    </option>
                    <option value="PERMANENT">
                      PERMANEN (Pindah posisi tetap)
                    </option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-800 mb-1">
                    Tanggal Pergerakan
                  </label>
                  <input
                    type="date"
                    value={replaceMovedAt}
                    onChange={(e) => setReplaceMovedAt(e.target.value)}
                    required
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-800 mb-1">
                  Catatan Alasan (misal: Expired / Refill / Tabung Bocor){" "}
                  <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  value={replaceReason}
                  onChange={(e) => setReplaceReason(e.target.value)}
                  required
                  placeholder="Contoh: APAR expired Des 2026, dikirim ke vendor refill dan diganti sementara oleh AP-CAD-01"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded bg-white"
                />
              </div>

              <button
                type="submit"
                disabled={submitting || activeOperationalDevices.length === 0}
                className="px-4 py-2 bg-blue-700 hover:bg-blue-800 disabled:bg-blue-400 text-white text-sm font-semibold rounded border border-blue-800"
              >
                {submitting ? "Memproses..." : "Catat Pergantian Unit"}
              </button>
            </form>
          ) : (
            <form onSubmit={handleRelocateSubmit} className="p-5 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-800 mb-1">
                    Pilih Unit <span className="text-red-600">*</span>
                  </label>
                  <select
                    value={relocateDeviceId}
                    onChange={(e) => setRelocateDeviceId(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded bg-white"
                  >
                    {devices.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.deviceCode} - {d.currentLocationName}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-800 mb-1">
                    Lokasi Tujuan <span className="text-red-600">*</span>
                  </label>
                  <select
                    value={relocateTargetLocationId}
                    onChange={(e) =>
                      setRelocateTargetLocationId(Number(e.target.value))
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded bg-white"
                  >
                    {locations.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.departmentName} - {l.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-800 mb-1">
                    Ubah Status (Opsional)
                  </label>
                  <select
                    value={relocateStatus}
                    onChange={(e) => setRelocateStatus(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded bg-white"
                  >
                    <option value="">Tetap seperti sebelumnya</option>
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="SPARE">SPARE</option>
                    <option value="MAINTENANCE">MAINTENANCE</option>
                    <option value="EXPIRED">EXPIRED</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-800 mb-1">
                    Tanggal Pindah
                  </label>
                  <input
                    type="date"
                    value={relocateMovedAt}
                    onChange={(e) => setRelocateMovedAt(e.target.value)}
                    required
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="inline-flex items-center gap-2 text-sm text-slate-800">
                  <input
                    type="checkbox"
                    checked={updateHomeLocation}
                    onChange={(e) => setUpdateHomeLocation(e.target.checked)}
                    className="h-4 w-4 border-slate-300 rounded"
                  />
                  Jadikan lokasi tujuan sebagai posisi tetap (Home Location) baru
                </label>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-800 mb-1">
                  Alasan Perpindahan <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  value={relocateReason}
                  onChange={(e) => setRelocateReason(e.target.value)}
                  required
                  placeholder="Contoh: Penambahan titik proteksi baru di Line 2"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded bg-white"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 bg-blue-700 hover:bg-blue-800 disabled:bg-blue-400 text-white text-sm font-semibold rounded border border-blue-800"
              >
                {submitting ? "Memproses..." : "Catat Perpindahan Lokasi"}
              </button>
            </form>
          )}
        </div>
      )}

      {/* Panel Penggantian Sementara Aktif */}
      <div className="bg-white border border-slate-300 rounded overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50">
          <h2 className="text-sm font-bold text-slate-900">
            Penggantian Sementara Aktif (Unit Cadangan Sedang Dipakai)
          </h2>
        </div>

        {restoringItem && (
          <form
            onSubmit={handleRestoreSubmit}
            className="p-4 bg-blue-50 border-b border-blue-200 space-y-3"
          >
            <div className="text-sm font-semibold text-slate-900">
              Kembalikan Unit Asli: {restoringItem.oldDeviceCode} ke{" "}
              {restoringItem.placedLocationName} (dan tarik{" "}
              {restoringItem.spareDeviceCode} kembali ke cadangan)
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tanggal Expired Baru (jika sudah refill)
                </label>
                <input
                  type="date"
                  value={restoreExpiredAt}
                  onChange={(e) => setRestoreExpiredAt(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded bg-white"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Catatan Pengembalian
                </label>
                <input
                  type="text"
                  value={restoreReason}
                  onChange={(e) => setRestoreReason(e.target.value)}
                  required
                  className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded bg-white"
                />
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={submitting}
                className="px-3 py-1.5 bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold rounded"
              >
                Konfirmasi Kembalikan Unit
              </button>
              <button
                type="button"
                onClick={() => setRestoringItem(null)}
                className="px-3 py-1.5 bg-white border border-slate-300 text-slate-700 text-xs font-medium rounded"
              >
                Batal
              </button>
            </div>
          </form>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-600">
              <tr>
                <th className="px-4 py-2.5">Unit Cadangan Terpasang</th>
                <th className="px-4 py-2.5">Menggantikan Unit</th>
                <th className="px-4 py-2.5">Posisi Unit Asli Saat Ini</th>
                <th className="px-4 py-2.5">Lokasi Titik Penempatan</th>
                {canCreate && <th className="px-4 py-2.5 text-right">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {activeReplacements.length === 0 ? (
                <tr>
                  <td
                    colSpan={canCreate ? 5 : 4}
                    className="px-4 py-6 text-center text-slate-500"
                  >
                    Tidak ada unit dalam status penggantian sementara.
                  </td>
                </tr>
              ) : (
                activeReplacements.map((item) => (
                  <tr key={item.spareDeviceId}>
                    <td className="px-4 py-2.5 font-semibold text-slate-900">
                      <Link
                        href={`/devices/${item.spareDeviceId}`}
                        className="text-blue-700 hover:underline"
                      >
                        {item.spareDeviceCode}
                      </Link>
                      <div className="text-xs font-normal text-slate-500">
                        {item.spareDeviceType}
                      </div>
                    </td>
                    <td className="px-4 py-2.5">
                      <Link
                        href={`/devices/${item.oldDeviceId}`}
                        className="font-semibold text-blue-700 hover:underline"
                      >
                        {item.oldDeviceCode}
                      </Link>
                      <div className="mt-0.5">
                        <DeviceStatusBadge status={item.oldDeviceStatus} />
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-slate-700">
                      {item.oldCurrentLocationName}
                    </td>
                    <td className="px-4 py-2.5 text-slate-700">
                      {item.placedDepartmentName} - {item.placedLocationName}
                    </td>
                    {canCreate && (
                      <td className="px-4 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => setRestoringItem(item)}
                          className="px-3 py-1 bg-white hover:bg-slate-100 border border-slate-300 text-xs font-semibold text-slate-800 rounded"
                        >
                          Kembalikan Unit Asli
                        </button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Riwayat Lengkap Pergerakan */}
      <div className="bg-white border border-slate-300 rounded overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50">
          <h2 className="text-sm font-bold text-slate-900">
            Log Riwayat Pergerakan & Pergantian Unit
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-600">
              <tr>
                <th className="px-4 py-2.5">Tanggal</th>
                <th className="px-4 py-2.5">Unit</th>
                <th className="px-4 py-2.5">Jenis Aktivitas</th>
                <th className="px-4 py-2.5">Asal -&gt; Tujuan</th>
                <th className="px-4 py-2.5">Unit Terkait</th>
                <th className="px-4 py-2.5">Alasan / Catatan</th>
                <th className="px-4 py-2.5">Oleh</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {movements.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-6 text-center text-slate-500"
                  >
                    Belum ada riwayat pergerakan unit.
                  </td>
                </tr>
              ) : (
                movements.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 text-xs text-slate-600 whitespace-nowrap">
                      {new Date(m.movedAt).toLocaleDateString("id-ID")}
                    </td>
                    <td className="px-4 py-2.5 font-semibold text-slate-900 whitespace-nowrap">
                      <Link
                        href={`/devices/${m.deviceId}`}
                        className="text-blue-700 hover:underline"
                      >
                        {m.deviceCode}
                      </Link>
                    </td>
                    <td className="px-4 py-2.5 text-xs">
                      <div className="font-semibold text-slate-800">
                        {MOVEMENT_TYPE_LABEL[m.movementType] || m.movementType}
                      </div>
                      {m.replacementNature && (
                        <div className="text-slate-500">
                          Sifat: {m.replacementNature}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-700">
                      <span>{m.fromLocationName || "Registrasi Baru"}</span>
                      <span className="mx-1 text-slate-400">-&gt;</span>
                      <span className="font-medium text-slate-900">
                        {m.toDepartmentName} - {m.toLocationName}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-xs font-medium text-slate-800">
                      {m.relatedDeviceCode ? (
                        <Link
                          href={`/devices/${m.relatedDeviceId}`}
                          className="text-blue-700 hover:underline"
                        >
                          {m.relatedDeviceCode}
                        </Link>
                      ) : (
                        "-"
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-700">
                      {m.reason}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-600 whitespace-nowrap">
                      {m.movedByName}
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
