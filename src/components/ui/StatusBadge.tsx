import type {
  DeviceStatus,
  InspectionStatus,
  OverallCondition,
} from "@/types";

const STATUS_STYLE: Record<DeviceStatus, { label: string; className: string }> = {
  ACTIVE: {
    label: "ACTIVE",
    className: "bg-emerald-50 text-emerald-800 border-emerald-300",
  },
  SPARE: {
    label: "SPARE (FREE)",
    className: "bg-blue-50 text-blue-800 border-blue-300",
  },
  MAINTENANCE: {
    label: "MAINTENANCE",
    className: "bg-amber-50 text-amber-800 border-amber-300",
  },
  EXPIRED: {
    label: "EXPIRED",
    className: "bg-red-50 text-red-800 border-red-300",
  },
  SCRAPPED: {
    label: "AFKIR / NONAKTIF",
    className: "bg-slate-100 text-slate-700 border-slate-300",
  },
};

export function DeviceStatusBadge({ status }: { status: DeviceStatus }) {
  const cfg = STATUS_STYLE[status] || {
    label: status,
    className: "bg-slate-100 text-slate-700 border-slate-300",
  };

  return (
    <span
      className={`inline-block px-2 py-0.5 text-xs font-semibold border rounded ${cfg.className}`}
    >
      {cfg.label}
    </span>
  );
}

const INSPECTION_STATUS_STYLE: Record<
  InspectionStatus,
  { label: string; className: string }
> = {
  PENDING_SHE_VERIFICATION: {
    label: "Menunggu Double Check SHE",
    className: "bg-amber-50 text-amber-800 border-amber-300",
  },
  VERIFIED: {
    label: "Terverifikasi SHE",
    className: "bg-emerald-50 text-emerald-800 border-emerald-300",
  },
  REJECTED: {
    label: "Ditolak - Cek Ulang",
    className: "bg-red-50 text-red-800 border-red-300",
  },
  COMPLETED: {
    label: "Selesai (Standar)",
    className: "bg-blue-50 text-blue-800 border-blue-300",
  },
};

export function InspectionStatusBadge({
  status,
}: {
  status: InspectionStatus;
}) {
  const cfg = INSPECTION_STATUS_STYLE[status] || {
    label: status,
    className: "bg-slate-100 text-slate-700 border-slate-300",
  };

  return (
    <span
      className={`inline-block px-2 py-0.5 text-xs font-semibold border rounded ${cfg.className}`}
    >
      {cfg.label}
    </span>
  );
}

const CONDITION_STYLE: Record<
  OverallCondition,
  { label: string; className: string }
> = {
  GOOD: {
    label: "BAIK / NORMAL",
    className: "bg-emerald-50 text-emerald-800 border-emerald-300",
  },
  NEEDS_ATTENTION: {
    label: "PERLU PERHATIAN",
    className: "bg-amber-50 text-amber-800 border-amber-300",
  },
  CRITICAL: {
    label: "KRITIS / RUSAK",
    className: "bg-red-50 text-red-800 border-red-300",
  },
};

export function OverallConditionBadge({
  condition,
}: {
  condition: OverallCondition;
}) {
  const cfg = CONDITION_STYLE[condition] || {
    label: condition,
    className: "bg-slate-100 text-slate-700 border-slate-300",
  };

  return (
    <span
      className={`inline-block px-2 py-0.5 text-xs font-semibold border rounded ${cfg.className}`}
    >
      {cfg.label}
    </span>
  );
}
