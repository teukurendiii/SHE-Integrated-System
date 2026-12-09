import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePageUser } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import { getDepartmentScope } from "@/lib/department-scope";
import { getInspectionById } from "@/lib/queries/inspections";
import { PageHeader } from "@/components/ui/PageHeader";
import {
  InspectionStatusBadge,
  OverallConditionBadge,
} from "@/components/ui/StatusBadge";
import { SheVerifyForm } from "@/components/inspections/SheVerifyForm";

const RESULT_LABEL: Record<string, string> = {
  OK: "OK (Sesuai)",
  NOT_OK: "NOT OK (Temuan)",
  NA: "N/A",
};

export default async function InspectionDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requirePageUser("inspection.view");
  const departmentScope = getDepartmentScope(user);
  const { id } = await params;
  const inspectionId = Number(id);
  if (!Number.isInteger(inspectionId) || inspectionId <= 0) {
    notFound();
  }

  const inspection = await getInspectionById(inspectionId, departmentScope);
  if (!inspection) {
    notFound();
  }

  const canVerifyShe = hasPermission(user, "inspection.verify_she");
  const canCreate = hasPermission(user, "inspection.create");

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Detail Pengecekan: ${inspection.deviceCode} (${inspection.inspectionPeriod})`}
        description={`${inspection.categoryName} - ${inspection.deviceType} | ${inspection.departmentName} - ${inspection.locationName}`}
        actions={
          <>
            <Link
              href={`/devices/${inspection.deviceId}`}
              className="px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-800 text-sm font-medium border border-slate-300 rounded"
            >
              Lihat Detail Unit
            </Link>
            <Link
              href="/inspections"
              className="px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium border border-slate-300 rounded"
            >
              Kembali ke Daftar
            </Link>
          </>
        }
      />

      {inspection.status === "REJECTED" && (
        <div className="p-4 bg-red-50 border border-red-300 rounded text-sm text-red-900 flex flex-wrap items-center justify-between gap-3">
          <div>
            <strong>Pengecekan Ditolak Tim SHE:</strong>{" "}
            {inspection.sheNotes || "Perlu pengecekan ulang."}
          </div>
          {canCreate && (
            <Link
              href={`/inspections/new?deviceId=${inspection.deviceId}`}
              className="px-3 py-1.5 bg-red-700 hover:bg-red-800 text-white text-xs font-semibold rounded"
            >
              Input Pengecekan Ulang
            </Link>
          )}
        </div>
      )}

      {/* Ringkasan Alur 2 Tahap */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-300 rounded p-4 space-y-2 text-sm">
          <div className="text-xs font-bold uppercase text-slate-500">
            Tahap 1 - Pengecekan Awal
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-600">Status Proses:</span>
            <InspectionStatusBadge status={inspection.status} />
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-600">Kondisi Keseluruhan:</span>
            <OverallConditionBadge condition={inspection.overallCondition} />
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-600">Petugas Pengecekan:</span>
            <span className="font-semibold text-slate-900">
              {inspection.inspectorName}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-600">Waktu Cek:</span>
            <span className="text-slate-800">
              {new Date(inspection.inspectedAt).toLocaleString("id-ID")}
            </span>
          </div>
          <div className="pt-2 border-t border-slate-200">
            <span className="text-xs text-slate-500 block">
              Catatan Temuan Petugas:
            </span>
            <p className="text-slate-800 mt-0.5">
              {inspection.inspectorNotes || "-"}
            </p>
          </div>
        </div>

        <div className="bg-white border border-slate-300 rounded p-4 space-y-2 text-sm">
          <div className="text-xs font-bold uppercase text-slate-500">
            Tahap 2 - Double Check PIC Tim SHE
          </div>
          {!inspection.requiresDoubleCheck ? (
            <p className="text-slate-600 pt-2">
              Kategori unit ini ({inspection.categoryCode}) menggunakan alur
              pengecekan standar (tanpa tahap double check SHE).
            </p>
          ) : (
            <>
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Keputusan SHE:</span>
                <span className="font-semibold text-slate-900">
                  {inspection.sheDecision || "Menunggu Konfirmasi"}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Verifikator SHE:</span>
                <span className="font-semibold text-slate-900">
                  {inspection.sheVerifierName || "-"}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Waktu Verifikasi:</span>
                <span className="text-slate-800">
                  {inspection.sheVerifiedAt
                    ? new Date(inspection.sheVerifiedAt).toLocaleString("id-ID")
                    : "-"}
                </span>
              </div>
              <div className="pt-2 border-t border-slate-200">
                <span className="text-xs text-slate-500 block">
                  Catatan Verifikator SHE:
                </span>
                <p className="text-slate-800 mt-0.5">
                  {inspection.sheNotes || "-"}
                </p>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Form Konfirmasi Khusus PIC SHE jika status masih menunggu */}
      {inspection.requiresDoubleCheck &&
        inspection.status === "PENDING_SHE_VERIFICATION" &&
        canVerifyShe && (
          <SheVerifyForm
            inspectionId={inspection.id}
            deviceCode={inspection.deviceCode}
            isSameInspector={inspection.inspectorId === user.id}
            isSuperUser={user.isSuperUser}
          />
        )}

      {/* Detail Checklist Items */}
      <div className="bg-white border border-slate-300 rounded overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50">
          <h2 className="text-sm font-bold text-slate-900">
            Rincian Item Checklist
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-600">
              <tr>
                <th className="px-4 py-2.5 w-12">No</th>
                <th className="px-4 py-2.5">Item Pemeriksaan</th>
                <th className="px-4 py-2.5">Hasil</th>
                <th className="px-4 py-2.5">Catatan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {inspection.items.length === 0 ? (
                <tr>
                  <td
                    colSpan={4}
                    className="px-4 py-6 text-center text-slate-500"
                  >
                    Tidak ada item checklist rincian pada pengecekan ini.
                  </td>
                </tr>
              ) : (
                inspection.items.map((it, idx) => (
                  <tr key={it.id}>
                    <td className="px-4 py-2.5 text-slate-500">{idx + 1}</td>
                    <td className="px-4 py-2.5 font-medium text-slate-900">
                      {it.itemLabelSnapshot}
                      {it.descriptionSnapshot && (
                        <div className="mt-1 text-xs font-normal text-slate-600">
                          {it.descriptionSnapshot}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`px-2 py-0.5 text-xs font-semibold rounded border ${
                          it.result === "OK"
                            ? "bg-emerald-50 text-emerald-800 border-emerald-300"
                            : it.result === "NOT_OK"
                            ? "bg-red-50 text-red-800 border-red-300"
                            : "bg-slate-100 text-slate-700 border-slate-300"
                        }`}
                      >
                        {RESULT_LABEL[it.result] || it.result}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-700">
                      {it.notes || "-"}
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
