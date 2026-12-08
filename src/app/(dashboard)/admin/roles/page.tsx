import Link from "next/link";
import { requirePageUser } from "@/lib/auth";
import {
  listPermissions,
  listRolesWithPermissions,
} from "@/lib/queries/admin";
import { PageHeader } from "@/components/ui/PageHeader";
import { RolePermissionMatrix } from "@/components/admin/RolePermissionMatrix";

export default async function AdminRolesPage() {
  await requirePageUser("admin.roles_permissions");

  const [roles, permissions] = await Promise.all([
    listRolesWithPermissions(),
    listPermissions(),
  ]);

  return (
    <div>
      <PageHeader
        title="Role & Matriks Hak Akses"
        description="Konfigurasi izin akses granular untuk setiap role di seluruh modul aplikasi."
        actions={
          <Link
            href="/admin"
            className="px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium border border-slate-300 rounded"
          >
            Kembali ke Control Panel
          </Link>
        }
      />

      <RolePermissionMatrix roles={roles} permissions={permissions} />
    </div>
  );
}
