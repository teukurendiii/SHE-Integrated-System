import Link from "next/link";
import { requirePageUser } from "@/lib/auth";
import {
  getDepartments,
  getDeviceCategories,
  getLocations,
} from "@/lib/queries/master";
import { PageHeader } from "@/components/ui/PageHeader";
import { MasterConfigPanel } from "@/components/admin/MasterConfigPanel";

export default async function AdminMasterPage() {
  await requirePageUser("admin.master_data");

  const [categories, departments, locations] = await Promise.all([
    getDeviceCategories(false),
    getDepartments(false),
    getLocations(false),
  ]);

  return (
    <div>
      <PageHeader
        title="Master Kategori, Atribut & Lokasi"
        description="Tambah kategori safety device, atribut dinamis per kategori, departemen, dan lokasi pabrik."
        actions={
          <Link
            href="/admin"
            className="px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium border border-slate-300 rounded"
          >
            Kembali ke Control Panel
          </Link>
        }
      />

      <MasterConfigPanel
        categories={categories}
        departments={departments}
        locations={locations}
      />
    </div>
  );
}
