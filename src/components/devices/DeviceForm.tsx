"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import type {
  DeviceCategoryItem,
  DeviceListItem,
  DeviceStatus,
  DepartmentItem,
  LocationItem,
} from "@/types";

interface DeviceFormProps {
  mode: "create" | "edit";
  categories: DeviceCategoryItem[];
  departments: DepartmentItem[];
  locations: LocationItem[];
  initialData?: DeviceListItem;
  readOnly?: boolean;
}

const controlClass =
  "h-10 min-w-0 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-800 outline-none transition focus:border-teal-700 focus:ring-2 focus:ring-teal-100 disabled:bg-slate-50 disabled:text-slate-500";
const labelClass = "mb-1 block text-[11px] font-semibold text-slate-700";

export function DeviceForm({
  mode,
  categories,
  departments,
  locations,
  initialData,
  readOnly = false,
}: DeviceFormProps) {
  const router = useRouter();
  const defaultCategoryId = initialData?.categoryId ?? categories[0]?.id ?? 0;
  const defaultHomeLocationName =
    initialData?.homeLocationName ?? locations[0]?.name ?? "";
  const defaultCurrentLocationName =
    mode === "edit"
      ? initialData?.currentLocationName ?? ""
      : defaultHomeLocationName;
  const defaultLocation = locations.find(
    (location) =>
      location.name.toLowerCase() ===
      defaultCurrentLocationName.trim().toLowerCase()
  );

  const [deviceCode, setDeviceCode] = useState(initialData?.deviceCode ?? "");
  const [categoryId, setCategoryId] = useState<number>(defaultCategoryId);
  const [deviceType, setDeviceType] = useState(initialData?.deviceType ?? "");
  const [brand, setBrand] = useState(initialData?.brand ?? "");
  const [departmentId, setDepartmentId] = useState(
    initialData?.departmentId ??
      defaultLocation?.departmentId ??
      departments[0]?.id ??
      0
  );
  const [homeLocationName, setHomeLocationName] = useState(
    defaultHomeLocationName
  );
  const [currentLocationName, setCurrentLocationName] = useState(
    defaultCurrentLocationName
  );
  const [currentLocationEdited, setCurrentLocationEdited] = useState(false);
  const [status, setStatus] = useState<DeviceStatus>(
    initialData?.status ?? "ACTIVE"
  );
  const [isSparePool, setIsSparePool] = useState<boolean>(
    initialData?.isSparePool ?? false
  );
  const [expiredAt, setExpiredAt] = useState(initialData?.expiredAt ?? "");
  const [notes, setNotes] = useState(initialData?.notes ?? "");
  const [attributes, setAttributes] = useState<Record<string, string>>(
    Object.fromEntries(
      Object.entries(initialData?.attributes ?? {}).map(([k, v]) => [
        k,
        v === null || v === undefined ? "" : String(v),
      ])
    )
  );

  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const selectedCategory = categories.find((c) => c.id === categoryId);
  const categoryDisplayName =
    selectedCategory?.code === "EYEWASH"
      ? "Eyewash"
      : selectedCategory?.code === "HYDRANT"
      ? "Hydrant"
      : selectedCategory?.code === "TANDU"
      ? "Tandu"
      : selectedCategory?.code || "Perangkat";
  const typeLabel =
    selectedCategory?.code === "APAR"
      ? "Media"
      : selectedCategory?.code === "EYEWASH"
      ? "Jenis"
      : "Jenis / Model";

  function updateAttribute(key: string, value: string) {
    setAttributes((prev) => ({ ...prev, [key]: value }));
  }

  function handleCategoryChange(nextCategoryId: number) {
    const nextCategory = categories.find(
      (category) => category.id === nextCategoryId
    );
    const previousCategory = selectedCategory;
    setCategoryId(nextCategoryId);
    setAttributes((previous) =>
      Object.fromEntries(
        (nextCategory?.attributes ?? []).map((attribute) => [
          attribute.attrKey,
          previous[attribute.attrKey] ?? "",
        ])
      )
    );

    if (nextCategory?.code === "EYEWASH") {
      setDeviceType((previous) =>
        previous === "Standing" || previous === "Portable" ? previous : "Standing"
      );
      setBrand("");
    } else if (previousCategory?.code === "EYEWASH") {
      setDeviceType("");
    }

    if (nextCategory?.code !== "APAR") {
      setExpiredAt("");
      setIsSparePool(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (readOnly) return;

    setError(null);
    setSuccess(null);
    setSaving(true);

    try {
      const url =
        mode === "create"
          ? "/api/devices"
          : `/api/devices/${initialData?.id}`;
      const method = mode === "create" ? "POST" : "PATCH";

      const payload = {
        deviceCode,
        categoryId,
        departmentId,
        deviceType,
        brand: selectedCategory?.code === "EYEWASH" ? null : brand || null,
        homeLocationName,
        currentLocationName:
          mode === "create" ? currentLocationName : undefined,
        status,
        isSparePool: selectedCategory?.code === "APAR" ? isSparePool : false,
        expiredAt: selectedCategory?.code === "APAR" ? expiredAt || null : null,
        notes: notes || null,
        attributes,
      };

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Gagal menyimpan data device");
        return;
      }

      if (mode === "create") {
        router.push(`/devices/${data.id}`);
        router.refresh();
      } else {
        setSuccess("Perubahan data device berhasil disimpan.");
        router.refresh();
      }
    } catch {
      setError("Terjadi kesalahan jaringan saat menyimpan data");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="min-w-0 w-full space-y-3.5">
      {error && (
        <div
          role="alert"
          className="rounded-md border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-800"
        >
          {error}
        </div>
      )}
      {success && (
        <div
          role="status"
          className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm text-emerald-800"
        >
          {success}
        </div>
      )}

      <section className="min-w-0 w-full rounded-lg border border-slate-200 bg-white p-4 sm:p-5">
        <div className="mb-4 flex items-center gap-2.5">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded bg-teal-50 text-[10px] font-bold text-teal-700">
            01
          </span>
          <div>
            <h2 className="text-sm font-bold text-slate-800">
              Identitas Perangkat
            </h2>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Data utama dan lokasi unit.
            </p>
          </div>
        </div>

        <div className="grid min-w-0 grid-cols-1 gap-x-3 gap-y-2.5 md:grid-cols-2">
          <div>
            <label className={labelClass}>
              Nomor Unik Device <span className="text-red-600">*</span>
            </label>
            <input
              type="text"
              value={deviceCode}
              onChange={(e) => setDeviceCode(e.target.value)}
              disabled={readOnly}
              required
              placeholder="Contoh: HY-01, AP-01, AP-CAD-01"
              className={controlClass}
            />
          </div>

          <div>
            <label className={labelClass}>
              Kategori <span className="text-red-600">*</span>
            </label>
            <select
              value={categoryId}
              onChange={(e) => handleCategoryChange(Number(e.target.value))}
              disabled={readOnly}
              className={controlClass}
            >
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.code}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className={labelClass}>
              Departemen <span className="text-red-600">*</span>
            </label>
            <select
              value={departmentId}
              onChange={(e) => setDepartmentId(Number(e.target.value))}
              disabled={readOnly}
              required
              className={controlClass}
            >
              <option value="">Pilih departemen</option>
              {departments.map((department) => (
                <option key={department.id} value={department.id}>
                  {department.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className={labelClass}>
              Status Unit <span className="text-red-600">*</span>
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as DeviceStatus)}
              disabled={readOnly}
              className={controlClass}
            >
              <option value="ACTIVE">ACTIVE</option>
              <option value="SPARE">SPARE</option>
              <option value="MAINTENANCE">MAINTENANCE</option>
              <option value="EXPIRED">EXPIRED</option>
              <option value="SCRAPPED">SCRAPPED</option>
            </select>
          </div>

          <div>
            <label className={labelClass}>
              Lokasi Penempatan Tetap / Home Location{" "}
              <span className="text-red-600">*</span>
            </label>
            <input
              type="text"
              value={homeLocationName}
              onChange={(e) => {
                const nextName = e.target.value;
                setHomeLocationName(nextName);
                if (mode === "create" && !currentLocationEdited) {
                  setCurrentLocationName(nextName);
                }
              }}
              disabled={readOnly}
              required
              maxLength={255}
              placeholder="Masukkan nama lokasi penempatan tetap"
              className={controlClass}
            />
            <p className="mt-1 text-[10px] text-slate-500">
              Lokasi acuan penempatan unit.
            </p>
          </div>

          <div>
            <label className={labelClass}>
              Lokasi Fisik Saat Ini{" "}
              {mode === "create" && <span className="text-red-600">*</span>}
            </label>
            {mode === "create" ? (
              <>
                <div className="relative min-w-0">
                  <input
                    type="text"
                    list="device-current-location-options"
                    value={currentLocationName}
                    onChange={(e) => {
                      setCurrentLocationEdited(true);
                      setCurrentLocationName(e.target.value);
                    }}
                    disabled={readOnly}
                    required
                    maxLength={150}
                    placeholder="Masukkan atau pilih lokasi fisik"
                    className={`${controlClass} pl-9`}
                  />
                  <LocationPinIcon className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" />
                </div>
                <datalist id="device-current-location-options">
                  {locations.map((location) => (
                    <option
                      key={location.id}
                      value={location.name}
                      label={`${location.departmentName} - ${location.locationType}`}
                    />
                  ))}
                </datalist>
                <p className="mt-1 text-[10px] text-slate-500">
                  Lokasi baru akan dibuat di departemen terpilih.
                </p>
              </>
            ) : (
              <>
                <div
                  aria-readonly="true"
                  className={`${controlClass} flex items-center gap-2 bg-slate-50`}
                >
                  <LocationPinIcon />
                  <span className="truncate">
                    {initialData?.currentLocationName}
                  </span>
                </div>
                <p className="mt-1 text-[10px] text-slate-500">
                  Perubahan lokasi dicatat melalui menu Pergerakan &amp;
                  Pergantian.
                </p>
              </>
            )}
          </div>
        </div>
      </section>

      <section className="min-w-0 w-full rounded-lg border border-slate-200 bg-white p-4 sm:p-5">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded bg-teal-50 text-[10px] font-bold text-teal-700">
              02
            </span>
            <h2 className="truncate text-sm font-bold text-slate-800">
              Spesifikasi {categoryDisplayName}
            </h2>
          </div>
          {selectedCategory && (
            <span className="shrink-0 rounded border border-slate-200 bg-slate-50 px-1.5 py-1 text-[9px] font-bold text-slate-500">
              {selectedCategory.code}
            </span>
          )}
        </div>

        <div className="grid min-w-0 grid-cols-1 gap-x-3 gap-y-2.5 md:grid-cols-2">
          <div>
            <label className={labelClass}>
              {typeLabel} <span className="text-red-600">*</span>
            </label>
            {selectedCategory?.code === "EYEWASH" ? (
              <select
                value={
                  deviceType === "Standing" || deviceType === "Portable"
                    ? deviceType
                    : ""
                }
                onChange={(e) => setDeviceType(e.target.value)}
                disabled={readOnly}
                required
                className={controlClass}
              >
                <option value="">Pilih jenis eyewash</option>
                <option value="Standing">Standing</option>
                <option value="Portable">Portable</option>
              </select>
            ) : (
              <input
                type="text"
                value={deviceType}
                onChange={(e) => setDeviceType(e.target.value)}
                disabled={readOnly}
                required
                placeholder="Contoh: Dry Chemical, Pillar Hydrant, Tandu Lipat"
                className={controlClass}
              />
            )}
          </div>

          {selectedCategory?.code !== "EYEWASH" && (
            <div>
              <label className={labelClass}>Merk / Brand</label>
              <input
                type="text"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                disabled={readOnly}
                placeholder="Contoh: Yamato, Servvo, Ozeki"
                className={controlClass}
              />
            </div>
          )}

          {selectedCategory?.attributes.map((attr) => {
            const val = attributes[attr.attrKey] ?? "";
            return (
              <div key={attr.id}>
                <label className={labelClass}>
                  {attr.attrLabel}
                  {attr.unit ? ` (${attr.unit})` : ""}
                  {attr.isRequired && (
                    <span className="text-red-600"> *</span>
                  )}
                </label>

                {attr.inputType === "SELECT" && attr.selectOptions ? (
                  <select
                    value={val}
                    onChange={(e) =>
                      updateAttribute(attr.attrKey, e.target.value)
                    }
                    disabled={readOnly}
                    required={attr.isRequired}
                    className={controlClass}
                  >
                    <option value="">Pilih {attr.attrLabel}</option>
                    {attr.selectOptions.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                ) : attr.inputType === "BOOLEAN" ? (
                  <select
                    value={val}
                    onChange={(e) =>
                      updateAttribute(attr.attrKey, e.target.value)
                    }
                    disabled={readOnly}
                    required={attr.isRequired}
                    className={controlClass}
                  >
                    <option value="">Pilih</option>
                    <option value="true">Ya</option>
                    <option value="false">Tidak</option>
                  </select>
                ) : (
                  <input
                    type={
                      attr.inputType === "NUMBER"
                        ? "number"
                        : attr.inputType === "DATE"
                        ? "date"
                        : "text"
                    }
                    step={attr.inputType === "NUMBER" ? "any" : undefined}
                    value={val}
                    onChange={(e) =>
                      updateAttribute(attr.attrKey, e.target.value)
                    }
                    disabled={readOnly}
                    required={attr.isRequired}
                    className={controlClass}
                  />
                )}
              </div>
            );
          })}

          {selectedCategory?.code === "APAR" && (
            <div>
              <label className={labelClass}>
                Tanggal Expired / Jadwal Refill
              </label>
              <input
                type="date"
                value={expiredAt}
                onChange={(e) => setExpiredAt(e.target.value)}
                disabled={readOnly}
                className={controlClass}
              />
            </div>
          )}
        </div>

        {(!selectedCategory || selectedCategory.attributes.length === 0) && (
          <p className="mt-3 text-xs text-slate-500">
            Kategori ini belum memiliki atribut spesifik tambahan.
          </p>
        )}

        {selectedCategory?.code === "APAR" && (
          <label className="mt-4 inline-flex items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={isSparePool}
              onChange={(e) => setIsSparePool(e.target.checked)}
              disabled={readOnly}
              className="h-4 w-4 rounded border-slate-300 accent-teal-700"
            />
            Tandai sebagai unit cadangan (APAR Free / Spare Pool)
          </label>
        )}

        <div className="mt-4">
          <label className={labelClass}>Catatan Tambahan</label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            disabled={readOnly}
            className="min-h-10 min-w-0 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-teal-700 focus:ring-2 focus:ring-teal-100 disabled:bg-slate-50"
          />
        </div>
      </section>

      {!readOnly && (
        <div className="flex flex-col-reverse gap-2 pb-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={() =>
              router.push(
                mode === "create" ? "/devices" : `/devices/${initialData?.id}`
              )
            }
            className="h-10 rounded-md border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={saving}
            className="flex h-10 items-center justify-center gap-2 rounded-md border border-teal-800 bg-teal-700 px-4 text-sm font-semibold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2"
          >
            <SaveIcon />
            {saving
              ? "Menyimpan..."
              : mode === "create"
              ? "Simpan Perangkat"
              : "Simpan Perangkat"}
          </button>
        </div>
      )}
    </form>
  );
}

function LocationPinIcon({ className = "" }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      className={`h-4 w-4 shrink-0 text-slate-400 ${className}`}
    >
      <path
        d="M19 10.2c0 5-7 10.3-7 10.3S5 15.2 5 10.2a7 7 0 1 1 14 0Z"
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <circle cx="12" cy="10" r="2.2" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}

function SaveIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      className="h-4 w-4"
    >
      <path
        d="M5 4.5h12l2.5 2.5v12.5H4.5v-15H5ZM8 4.5v5h8v-5M8 19.5v-7h8v7"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}
