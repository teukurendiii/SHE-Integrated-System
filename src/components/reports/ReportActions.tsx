"use client";

export function ReportActions({ csvUrl }: { csvUrl: string | null }) {
  return (
    <div className="flex items-center gap-2 print-hidden">
      {csvUrl && (
        <a
          href={csvUrl}
          className="px-3 py-2 bg-white hover:bg-slate-50 text-slate-800 text-sm font-semibold border border-slate-300 rounded"
        >
          Unduh CSV
        </a>
      )}
      <button
        type="button"
        onClick={() => window.print()}
        className="px-3 py-2 bg-slate-800 hover:bg-slate-900 text-white text-sm font-semibold border border-slate-900 rounded"
      >
        Cetak
      </button>
    </div>
  );
}
