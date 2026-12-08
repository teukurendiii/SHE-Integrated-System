import Link from "next/link";
import { requirePageUser } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import { listDevices } from "@/lib/queries/devices";
import { listChecklistTemplates } from "@/lib/queries/inspections";
import { InspectionForm } from "@/components/inspections/InspectionForm";

function getCurrentYearMonth(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

function getCurrentDateLabel(): string {
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date());
}

export default async function NewInspectionPage({
  searchParams,
}: {
  searchParams: Promise<{ deviceId?: string }>;
}) {
  const user = await requirePageUser("inspection.create");
  const sp = await searchParams;
  const initialDeviceId = sp.deviceId ? Number(sp.deviceId) : undefined;

  const canVerifyShe = hasPermission(user, "inspection.verify_she");
  const deptFilter =
    user.departmentId && !user.isSuperUser && !canVerifyShe
      ? user.departmentId
      : undefined;

  const [devices, templates] = await Promise.all([
    listDevices({ departmentId: deptFilter }),
    listChecklistTemplates(),
  ]);

  return (
    <div className="mx-auto max-w-4xl">
      <nav
        aria-label="Breadcrumb"
        className="mb-2 flex items-center gap-2 text-[10px] font-medium text-slate-500"
      >
        <Link href="/inspections" className="hover:text-teal-700">
          Checklist Inspeksi
        </Link>
        <span aria-hidden="true">›</span>
        <span className="text-teal-700">Inspeksi rutin</span>
      </nav>
      <h1 className="text-2xl font-bold tracking-tight text-slate-800">
        Checklist Inspeksi
      </h1>
      <p className="mb-4 mt-1 text-xs text-slate-500">
        Inspeksi rutin • {getCurrentDateLabel()}
      </p>
      <InspectionForm
        devices={devices}
        templates={templates}
        initialDeviceId={initialDeviceId}
        currentPeriod={getCurrentYearMonth()}
      />
    </div>
  );
}
