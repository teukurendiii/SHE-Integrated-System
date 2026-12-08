"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

interface SheVerifyFormProps {
  inspectionId: number;
  deviceCode: string;
  isSameInspector: boolean;
  isSuperUser: boolean;
}

export function SheVerifyForm({
  inspectionId,
  deviceCode,
  isSameInspector,
  isSuperUser,
}: SheVerifyFormProps) {
  const router = useRouter();
  const [sheNotes, setSheNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const blockedSameUser = isSameInspector && !isSuperUser;

  async function submitDecision(decision: "APPROVED" | "REJECTED") {
    setError(null);
    if (decision === "REJECTED" && sheNotes.trim().length < 3) {
      setError(
        "Catatan alasan wajib diisi saat menolak agar PIC Departemen tahu hal yang perlu dicek ulang."
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(`/api/inspections/${inspectionId}/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision,
          sheNotes: sheNotes.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Gagal memproses verifikasi SHE");
        return;
      }
      router.refresh();
    } catch {
      setError("Gagal terhubung ke server");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="bg-white border-2 border-amber-500 rounded p-5 space-y-4">
      <div>
        <h2 className="text-base font-bold text-slate-900">
          Konfirmasi Double Check PIC Tim SHE ({deviceCode})
        </h2>
        <p className="text-xs text-slate-600 mt-1">
          Periksa kembali fisik unit dan hasil pengecekan PIC Departemen di atas,
          lalu konfirmasi atau minta pengecekan ulang.
        </p>
      </div>

      {blockedSameUser && (
        <div className="p-3 bg-amber-50 border border-amber-300 text-amber-900 text-xs rounded">
          Anda adalah penginput pengecekan awal pada unit ini. Double check harus
          dikonfirmasi oleh PIC Tim SHE yang berbeda.
        </div>
      )}

      {error && (
        <div className="p-3 bg-red-50 border border-red-300 text-red-800 text-sm rounded">
          {error}
        </div>
      )}

      <div>
        <label className="block text-sm font-medium text-slate-800 mb-1">
          Catatan Verifikasi Tim SHE (wajib diisi jika ditolak)
        </label>
        <textarea
          rows={3}
          value={sheNotes}
          onChange={(e) => setSheNotes(e.target.value)}
          disabled={blockedSameUser}
          placeholder="Contoh: Sudah dicek ulang di lapangan, tekanan & segel sesuai."
          className="w-full px-3 py-2 text-sm border border-slate-300 rounded bg-white disabled:bg-slate-100"
        />
      </div>

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          disabled={submitting || blockedSameUser}
          onClick={() => submitDecision("APPROVED")}
          className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 text-white text-sm font-semibold rounded border border-emerald-800"
        >
          {submitting ? "Memproses..." : "Konfirmasi & Verifikasi (Approve)"}
        </button>
        <button
          type="button"
          disabled={submitting || blockedSameUser}
          onClick={() => submitDecision("REJECTED")}
          className="px-4 py-2 bg-red-700 hover:bg-red-800 disabled:bg-slate-300 text-white text-sm font-semibold rounded border border-red-800"
        >
          Tolak / Minta Cek Ulang
        </button>
      </div>
    </div>
  );
}
