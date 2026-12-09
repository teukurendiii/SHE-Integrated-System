import Link from "next/link";
import { requirePageUser } from "@/lib/auth";
import {
  listPermissions,
  listRolesWithPermissions,
  listUsersWithOverrides,
} from "@/lib/queries/admin";
import { getDepartments } from "@/lib/queries/master";
import { PageHeader } from "@/components/ui/PageHeader";
import { UserManagementPanel } from "@/components/admin/UserManagementPanel";

export default async function AdminUsersPage() {
  const user = await requirePageUser("admin.users");

  const [users, roles, departments, permissions] = await Promise.all([
    listUsersWithOverrides(),
    listRolesWithPermissions(),
    getDepartments(false),
    listPermissions(),
  ]);

  return (
    <div>
      <PageHeader
        title="Manajemen User & Override Hak Akses"
        description="Kelola akun dan izin. SuperUser dapat menetapkan satu atau beberapa departemen untuk PIC Produksi dan PIC SHE."
        actions={
          <Link
            href="/admin"
            className="px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium border border-slate-300 rounded"
          >
            Kembali ke Control Panel
          </Link>
        }
      />

      <UserManagementPanel
        users={users}
        roles={roles}
        departments={departments}
        permissions={permissions}
        isSuperUser={user.isSuperUser}
      />
    </div>
  );
}
