import Link from "next/link";
import { requirePageUser } from "@/lib/auth";
import { getDepartmentScope } from "@/lib/department-scope";
import {
  getDepartments,
  getDeviceCategories,
  getLocations,
} from "@/lib/queries/master";
import { DeviceForm } from "@/components/devices/DeviceForm";

export default async function NewDevicePage() {
  const user = await requirePageUser("device.create");
  const departmentScope = getDepartmentScope(user);

  const [categories, departments, locations] = await Promise.all([
    getDeviceCategories(),
    getDepartments(true, departmentScope),
    getLocations(true, departmentScope),
  ]);

  return (
    <div className="mx-auto min-w-0 w-full max-w-4xl">
      <nav
        aria-label="Breadcrumb"
        className="mb-2 flex items-center gap-2 text-[10px] font-medium text-slate-500"
      >
        <Link href="/devices" className="hover:text-teal-700">
          Inventaris Perangkat
        </Link>
        <span aria-hidden="true">›</span>
        <span className="text-teal-700">Tambah perangkat</span>
      </nav>
      <h1 className="text-2xl font-bold tracking-tight text-slate-800">
        Data Perangkat Keselamatan
      </h1>
      <p className="mb-4 mt-1 text-xs text-slate-500">
        Lengkapi identitas, lokasi, dan spesifikasi perangkat.
      </p>
      <DeviceForm
        mode="create"
        categories={categories}
        departments={departments}
        locations={locations}
      />
    </div>
  );
}
