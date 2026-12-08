"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type {
  ChecklistResult,
  ChecklistTemplateItem,
  DeviceListItem,
  OverallCondition,
} from "@/types";

interface InspectionFormProps {
  devices: DeviceListItem[];
  templates: ChecklistTemplateItem[];
  initialDeviceId?: number;
  currentPeriod: string;
}

interface ItemAnswer {
  templateItemId: number;
  itemLabelSnapshot: string;
  description: string | null;
  result: ChecklistResult;
  notes: string;
}

const controlClass =
  "h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-800 outline-none transition focus:border-teal-700 focus:ring-2 focus:ring-teal-100";
const labelClass = "mb-1 block text-[11px] font-semibold text-slate-700";

const resultOptions: {
  value: ChecklistResult;
  label: string;
  activeClass: string;
}[] = [
  {
    value: "OK",
    label: "Pass",
    activeClass: "border-emerald-300 bg-emerald-50 text-emerald-800",
  },
  {
    value: "NOT_OK",
    label: "Fail",
    activeClass: "border-red-300 bg-red-50 text-red-800",
  },
  {
    value: "NA",
    label: "N/A",
    activeClass: "border-slate-300 bg-slate-100 text-slate-700",
  },
];

export function InspectionForm({
  devices,
  templates,
  initialDeviceId,
  currentPeriod,
}: InspectionFormProps) {
  const router = useRouter();
  const eligibleDevices = devices.filter((d) => d.status !== "SCRAPPED");
  const defaultDevId =
    (initialDeviceId && eligibleDevices.some((d) => d.id === initialDeviceId)
      ? initialDeviceId
      : eligibleDevices[0]?.id) ?? 0;

  const [deviceId, setDeviceId] = useState<number>(defaultDevId);
  const [inspectionPeriod, setInspectionPeriod] = useState<string>(currentPeriod);
  const [overallCondition, setOverallCondition] =
    useState<OverallCondition>("GOOD");
  const [inspectorNotes, setInspectorNotes] = useState<string>("");
  const [answers, setAnswers] = useState<ItemAnswer[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const selectedDevice = eligibleDevices.find((d) => d.id === deviceId);

  useEffect(() => {
    if (!selectedDevice) {
      setAnswers([]);
      return;
    }
    const catTemplates = templates.filter(
      (t) => t.categoryId === selectedDevice.categoryId
    );
    setAnswers(
      catTemplates.map((t) => ({
        templateItemId: t.id,
        itemLabelSnapshot: t.itemLabel,
        description: t.description,
        result: "OK",
        notes: "",
      }))
    );
  }, [deviceId, selectedDevice?.categoryId, templates, selectedDevice]);

  function updateAnswer(
    idx: number,
    patch: Partial<Pick<ItemAnswer, "result" | "notes">>
  ) {
    setAnswers((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, ...patch } : row))
    );
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/inspections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          deviceId,
          inspectionPeriod,
          overallCondition,
          inspectorNotes: inspectorNotes || null,
          items: answers.map((a) => ({
            templateItemId: a.templateItemId,
            itemLabelSnapshot: a.itemLabelSnapshot,
            descriptionSnapshot: a.description,
            result: a.result,
            notes: a.notes || null,
          })),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Gagal menyimpan hasil pengecekan");
        return;
      }

      router.push(`/inspections/${data.id}`);
      router.refresh();
    } catch {
      setError("Terjadi kesalahan koneksi saat menyimpan");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3.5">
      {error && (
        <div
          role="alert"
          className="rounded-md border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-800"
        >
          {error}
        </div>
      )}

      <section className="rounded-lg border border-slate-200 bg-white p-4 sm:p-5">
        <div className="mb-4 flex items-center gap-2.5">
          <span className="flex h-6 w-6 items-center justify-center rounded bg-teal-50 text-[10px] font-bold text-teal-700">
            01
          </span>
          <div>
            <h2 className="text-sm font-bold text-slate-800">
              Perangkat dan Periode
            </h2>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Pilih unit dan periode pemeriksaan.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,1.5fr)_minmax(180px,0.7fr)]">
          <div>
            <label className={labelClass}>
              Pilih Safety Device <span className="text-red-600">*</span>
            </label>
            <select
              value={deviceId}
              onChange={(e) => setDeviceId(Number(e.target.value))}
              required
              className={controlClass}
            >
              {eligibleDevices.length === 0 && (
                <option value="">Tidak ada device tersedia untuk dicek</option>
              )}
              {eligibleDevices.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.deviceCode} ({d.categoryCode} - {d.deviceType}) |{" "}
                  {d.currentDepartmentCode} - {d.currentLocationName} [{d.status}]
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass}>
              Periode Pengecekan <span className="text-red-600">*</span>
            </label>
            <input
              type="month"
              value={inspectionPeriod}
              onChange={(e) => setInspectionPeriod(e.target.value)}
              required
              className={controlClass}
            />
          </div>
        </div>
      </section>

      {selectedDevice && (
        <section className="rounded-lg border border-slate-200 bg-white p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <span className="text-teal-700">
                <InspectionIcon />
              </span>
              <h2 className="text-sm font-bold text-slate-800">
                Ringkasan Perangkat
              </h2>
            </div>
            <span className="rounded bg-emerald-50 px-2 py-1 text-[9px] font-bold text-emerald-700">
              {selectedDevice.status}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-3 md:grid-cols-4">
            <SummaryItem
              label="Nomor Unik Device"
              value={selectedDevice.deviceCode}
            />
            <SummaryItem
              label="Kategori"
              value={`${selectedDevice.categoryCode} - ${selectedDevice.deviceType}`}
            />
            <SummaryItem
              label="Departemen"
              value={selectedDevice.currentDepartmentName}
            />
            <SummaryItem
              label="Lokasi Fisik Saat Ini"
              value={selectedDevice.currentLocationName}
            />
          </div>
        </section>
      )}

      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 sm:px-5">
          <div>
            <h2 className="text-sm font-bold text-slate-800">
              Pemeriksaan Kondisi
            </h2>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Pilih satu hasil untuk setiap poin.
            </p>
          </div>
          <span className="shrink-0 rounded bg-slate-100 px-2 py-1 text-[10px] font-semibold text-slate-600">
            {answers.length} poin
          </span>
        </div>

        <div className="hidden grid-cols-[minmax(0,1fr)_auto_minmax(190px,0.8fr)] gap-3 border-b border-slate-200 bg-slate-50 px-4 py-2 text-[10px] font-semibold text-slate-500 md:grid sm:px-5">
          <span>Poin pemeriksaan</span>
          <span>Hasil</span>
          <span>Catatan kondisi</span>
        </div>
        {answers.length === 0 ? (
          <div className="px-4 py-6 text-sm text-slate-600 sm:px-5">
            Kategori ini belum memiliki daftar item checklist khusus. Anda tetap
            dapat mencatat kondisi umum dan catatan temuan di bawah ini.
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {answers.map((answer, idx) => (
              <div
                key={answer.templateItemId}
                className="grid grid-cols-1 gap-3 px-4 py-3 md:grid-cols-[minmax(0,1fr)_auto_minmax(190px,0.8fr)] md:items-center sm:px-5"
              >
                <div className="flex min-w-0 items-start gap-2">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded bg-slate-100 text-[10px] font-bold text-slate-500">
                    {String(idx + 1).padStart(2, "0")}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-800">
                      {answer.itemLabelSnapshot}
                    </div>
                    {answer.description && (
                      <div className="mt-0.5 text-[10px] leading-4 text-slate-500">
                        {answer.description}
                      </div>
                    )}
                  </div>
                </div>

                <fieldset className="flex flex-wrap gap-1.5">
                  <legend className="sr-only">
                    Hasil untuk {answer.itemLabelSnapshot}
                  </legend>
                  {resultOptions.map((option) => {
                    const checked = answer.result === option.value;
                    return (
                      <label
                        key={option.value}
                        className={`flex h-8 cursor-pointer items-center gap-1.5 rounded border px-2 text-[10px] font-semibold transition focus-within:ring-2 focus-within:ring-teal-600 ${
                          checked
                            ? option.activeClass
                            : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                        }`}
                      >
                        <input
                          type="radio"
                          name={`inspection-result-${answer.templateItemId}`}
                          value={option.value}
                          checked={checked}
                          onChange={() =>
                            updateAnswer(idx, { result: option.value })
                          }
                          className="h-3 w-3 accent-teal-700"
                        />
                        {option.label}
                      </label>
                    );
                  })}
                </fieldset>

                <input
                  type="text"
                  value={answer.notes}
                  onChange={(e) =>
                    updateAnswer(idx, { notes: e.target.value })
                  }
                  placeholder="Tambahkan catatan"
                  aria-label={`Catatan untuk ${answer.itemLabelSnapshot}`}
                  className="h-8 w-full min-w-0 rounded border border-slate-200 bg-white px-2.5 text-[11px] text-slate-700 outline-none focus:border-teal-700 focus:ring-2 focus:ring-teal-100"
                />
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-lg border border-slate-200 bg-white p-4 sm:p-5">
        <div className="mb-4 flex items-center gap-2.5">
          <span className="flex h-6 w-6 items-center justify-center rounded bg-teal-50 text-[10px] font-bold text-teal-700">
            03
          </span>
          <h2 className="text-sm font-bold text-slate-800">
            Kesimpulan dan Catatan
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div>
            <label className={labelClass}>
              Kondisi Fisik Keseluruhan{" "}
              <span className="text-red-600">*</span>
            </label>
            <select
              value={overallCondition}
              onChange={(e) =>
                setOverallCondition(e.target.value as OverallCondition)
              }
              className={controlClass}
            >
              <option value="GOOD">BAIK / NORMAL (Siap Pakai)</option>
              <option value="NEEDS_ATTENTION">
                PERLU PERHATIAN (Ada Temuan Minor)
              </option>
              <option value="CRITICAL">
                KRITIS / RUSAK (Perlu Segera Diganti / Refill)
              </option>
            </select>
          </div>
          <div>
            <label className={labelClass}>Catatan Temuan / Tindak Lanjut</label>
            <textarea
              rows={2}
              value={inspectorNotes}
              onChange={(e) => setInspectorNotes(e.target.value)}
              placeholder="Catat temuan dan tindak lanjut."
              className="min-h-10 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-teal-700 focus:ring-2 focus:ring-teal-100"
            />
          </div>
        </div>
      </section>

      {selectedDevice && (
        <section className="rounded-lg border border-slate-200 bg-white p-4 sm:p-5">
          <h2 className="mb-3 text-sm font-bold text-slate-800">
            Tahapan Verifikasi
          </h2>
          <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
            <VerificationStep
              number="1"
              title="PIC Departemen"
              description="Hasil pemeriksaan direkam saat formulir dikirim."
              status="Belum dikirim"
              tone="teal"
            />
            <VerificationStep
              number="2"
              title="PIC Tim SHE"
              description={
                selectedDevice.requiresDoubleCheck
                  ? "Menunggu hasil pemeriksaan untuk double check."
                  : "Tidak diperlukan untuk kategori ini."
              }
              status={
                selectedDevice.requiresDoubleCheck
                  ? "Wajib double check"
                  : "Alur standar"
              }
              tone={selectedDevice.requiresDoubleCheck ? "amber" : "slate"}
            />
          </div>
        </section>
      )}

      <div className="flex flex-col-reverse gap-2 pb-2 sm:flex-row sm:justify-end">
        <button
          type="button"
          onClick={() => router.push("/inspections")}
          className="h-10 rounded-md border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
        >
          Batal
        </button>
        <button
          type="submit"
          disabled={submitting || eligibleDevices.length === 0}
          className="h-10 rounded-md border border-teal-800 bg-teal-700 px-4 text-sm font-semibold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2"
        >
          {submitting ? "Menyimpan..." : "Simpan Hasil Pemeriksaan"}
        </button>
      </div>
    </form>
  );
}

function SummaryItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <div className="text-[9px] font-semibold text-slate-500">{label}</div>
      <div className="mt-0.5 truncate text-[11px] font-semibold text-slate-800">
        {value}
      </div>
    </div>
  );
}

function VerificationStep({
  number,
  title,
  description,
  status,
  tone,
}: {
  number: string;
  title: string;
  description: string;
  status: string;
  tone: "teal" | "amber" | "slate";
}) {
  const toneClass =
    tone === "teal"
      ? "bg-teal-50 text-teal-700"
      : tone === "amber"
      ? "bg-amber-50 text-amber-800"
      : "bg-slate-100 text-slate-600";

  return (
    <div className="flex min-w-0 items-center gap-2.5 rounded-md border border-slate-200 bg-slate-50 px-3 py-2.5">
      <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded ${toneClass}`}>
        <span className="text-[10px] font-bold">{number}</span>
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-[10px] font-bold text-slate-700">{title}</div>
        <div className="mt-0.5 text-[9px] leading-4 text-slate-500">
          {description}
        </div>
      </div>
      <span className={`shrink-0 rounded px-1.5 py-1 text-[9px] font-bold ${toneClass}`}>
        {status}
      </span>
    </div>
  );
}

function InspectionIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      className="h-4 w-4"
    >
      <path
        d="M8 4h8M8 3h8v3H8zM6 4.5H4.5v16h15v-16H18M8 12l2.2 2.2L16 8.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
