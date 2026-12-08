import Link from "next/link";
import { requirePageUser } from "@/lib/auth";
import { hasAnyPermission, hasPermission } from "@/lib/permissions";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/ui/PageHeader";

export default async function AdminHomePage() {
  const user = await requirePageUser();
  const canAccessAdmin = hasAnyPermission(user, [
    "admin.users",
    "admin.roles_permissions",
    "admin.master_data",
  ]);
  if (!canAccessAdmin) {
    redirect("/?forbidden=1");
  }

  return (
    <div>
      <PageHeader
        title="SuperUser Control Panel"
        description="Pengaturan terpusat untuk Role, Matriks Hak Akses Fitur, Manajemen User, dan Master Data Sistem."
      />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {hasPermission(user, "admin.roles_permissions") && (
          <Link
            href="/admin/roles"
            className="block bg-white border border-slate-300 hover:border-blue-700 rounded p-5"
          >
            <h2 className="text-base font-bold text-slate-900">
              Role & Matriks Hak Akses
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Atur fitur, halaman, dan aksi mana saja yang bisa diakses oleh
              tiap role (lihat device, edit, pergerakan, cek dept, verifikasi
              SHE, laporan).
            </p>
            <span className="inline-block mt-3 text-xs font-semibold text-blue-700">
              Buka Matriks Role
            </span>
          </Link>
        )}

        {hasPermission(user, "admin.users") && (
          <Link
            href="/admin/users"
            className="block bg-white border border-slate-300 hover:border-blue-700 rounded p-5"
          >
            <h2 className="text-base font-bold text-slate-900">
              Manajemen User & Override Izin
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Buat akun user, tetapkan role serta departemen, dan atur
              pengecualian izin (ALLOW / DENY) secara spesifik per user.
            </p>
            <span className="inline-block mt-3 text-xs font-semibold text-blue-700">
              Kelola User
            </span>
          </Link>
        )}

        {hasPermission(user, "admin.master_data") && (
          <Link
            href="/admin/master"
            className="block bg-white border border-slate-300 hover:border-blue-700 rounded p-5"
          >
            <h2 className="text-base font-bold text-slate-900">
              Master Kategori, Atribut & Lokasi
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Tambah kategori safety device baru, tambah atribut spesifik per
              kategori, serta kelola departemen dan titik lokasi pabrik.
            </p>
            <span className="inline-block mt-3 text-xs font-semibold text-blue-700">
              Kelola Master Konfigurasi
            </span>
          </Link>
        )}
      </div>
    </div>
  );
}
