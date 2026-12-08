"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { PermissionItem, RoleItem } from "@/types";

interface RolePermissionMatrixProps {
  roles: RoleItem[];
  permissions: PermissionItem[];
}

export function RolePermissionMatrix({
  roles,
  permissions,
}: RolePermissionMatrixProps) {
  const router = useRouter();
  const [selectedByRole, setSelectedByRole] = useState<
    Record<number, Set<number>>
  >(() =>
    Object.fromEntries(
      roles.map((r) => [r.id, new Set(r.allowedPermissionIds)])
    )
  );

  useEffect(() => {
    setSelectedByRole(
      Object.fromEntries(
        roles.map((r) => [r.id, new Set(r.allowedPermissionIds)])
      )
    );
  }, [roles]);
  const [savingRoleId, setSavingRoleId] = useState<number | null>(null);
  const [newRoleCode, setNewRoleCode] = useState("");
  const [newRoleName, setNewRoleName] = useState("");
  const [newRoleDesc, setNewRoleDesc] = useState("");
  const [creatingRole, setCreatingRole] = useState(false);
  const [message, setMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Kelompokkan permission berdasarkan module
  const modules = Array.from(new Set(permissions.map((p) => p.module)));

  function togglePermission(roleId: number, permId: number) {
    setSelectedByRole((prev) => {
      const nextSet = new Set(prev[roleId] || []);
      if (nextSet.has(permId)) {
        nextSet.delete(permId);
      } else {
        nextSet.add(permId);
      }
      return { ...prev, [roleId]: nextSet };
    });
  }

  async function saveRole(role: RoleItem) {
    setMessage(null);
    setSavingRoleId(role.id);
    try {
      const permIds = Array.from(selectedByRole[role.id] || []);
      const res = await fetch("/api/admin/roles", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roleId: role.id, permissionIds: permIds }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessage({
          type: "error",
          text: data.error || "Gagal menyimpan matriks hak akses",
        });
        return;
      }
      setMessage({
        type: "success",
        text: `Hak akses untuk role ${role.name} berhasil diperbarui.`,
      });
      router.refresh();
    } catch {
      setMessage({ type: "error", text: "Gagal terhubung ke server" });
    } finally {
      setSavingRoleId(null);
    }
  }

  async function handleCreateRole(e: FormEvent) {
    e.preventDefault();
    setMessage(null);
    setCreatingRole(true);

    try {
      const res = await fetch("/api/admin/roles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: newRoleCode.toUpperCase(),
          name: newRoleName,
          description: newRoleDesc || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessage({
          type: "error",
          text: data.error || "Gagal membuat role baru",
        });
        return;
      }
      setNewRoleCode("");
      setNewRoleName("");
      setNewRoleDesc("");
      setMessage({
        type: "success",
        text: "Role baru berhasil ditambahkan. Atur hak aksesnya pada tabel di bawah.",
      });
      router.refresh();
    } catch {
      setMessage({ type: "error", text: "Gagal terhubung ke server" });
    } finally {
      setCreatingRole(false);
    }
  }

  return (
    <div className="space-y-6">
      {message && (
        <div
          className={`p-3 border text-sm rounded ${
            message.type === "success"
              ? "bg-emerald-50 border-emerald-300 text-emerald-800"
              : "bg-red-50 border-red-300 text-red-800"
          }`}
        >
          {message.text}
        </div>
      )}

      <div className="bg-white border border-slate-300 rounded overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50">
          <h2 className="text-sm font-bold text-slate-900">
            Matriks Hak Akses Fitur per Role
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Centang izin yang diizinkan untuk tiap role, lalu klik tombol Simpan
            pada kolom role tersebut. Role SUPERUSER selalu memiliki seluruh hak
            akses.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-300 text-xs uppercase text-slate-600">
              <tr>
                <th className="px-4 py-3 min-w-[260px]">
                  Modul & Fitur / Aksi
                </th>
                {roles.map((role) => (
                  <th
                    key={role.id}
                    className="px-4 py-3 text-center min-w-[140px]"
                  >
                    <div className="font-bold text-slate-900">{role.name}</div>
                    <div className="text-[11px] font-normal text-slate-500">
                      {role.code}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {modules.map((mod) => {
                const modPerms = permissions.filter((p) => p.module === mod);
                return modPerms.map((perm, idx) => (
                  <tr key={perm.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5">
                      {idx === 0 && (
                        <div className="text-[11px] font-bold uppercase tracking-wider text-blue-700 mb-0.5">
                          {mod}
                        </div>
                      )}
                      <div className="font-medium text-slate-900">
                        {perm.label}
                      </div>
                      <div className="text-xs text-slate-500">{perm.code}</div>
                    </td>

                    {roles.map((role) => {
                      const isSu = role.code === "SUPERUSER";
                      const checked =
                        isSu || (selectedByRole[role.id]?.has(perm.id) ?? false);

                      return (
                        <td key={role.id} className="px-4 py-2.5 text-center">
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={isSu}
                            onChange={() => togglePermission(role.id, perm.id)}
                            aria-label={`${role.name} - ${perm.label}`}
                            className="h-4 w-4 border-slate-300 rounded"
                          />
                        </td>
                      );
                    })}
                  </tr>
                ));
              })}
            </tbody>
            <tfoot className="bg-slate-50 border-t border-slate-300">
              <tr>
                <td className="px-4 py-3 text-xs font-semibold text-slate-600">
                  Simpan Perubahan per Role
                </td>
                {roles.map((role) => (
                  <td key={role.id} className="px-4 py-3 text-center">
                    {role.code === "SUPERUSER" ? (
                      <span className="text-xs text-slate-500">
                        Akses Penuh Tetap
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => saveRole(role)}
                        disabled={savingRoleId === role.id}
                        className="px-3 py-1.5 bg-blue-700 hover:bg-blue-800 disabled:bg-blue-400 text-white text-xs font-semibold rounded"
                      >
                        {savingRoleId === role.id ? "Menyimpan..." : "Simpan"}
                      </button>
                    )}
                  </td>
                ))}
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      <form
        onSubmit={handleCreateRole}
        className="bg-white border border-slate-300 rounded p-5"
      >
        <h2 className="text-sm font-bold text-slate-900 pb-3 mb-4 border-b border-slate-200">
          Tambah Role Kustom Baru
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-800 mb-1">
              Kode Role (Huruf Kapital) <span className="text-red-600">*</span>
            </label>
            <input
              type="text"
              value={newRoleCode}
              onChange={(e) => setNewRoleCode(e.target.value)}
              required
              placeholder="Contoh: WAREHOUSE_PIC"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded bg-white"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-800 mb-1">
              Nama Role <span className="text-red-600">*</span>
            </label>
            <input
              type="text"
              value={newRoleName}
              onChange={(e) => setNewRoleName(e.target.value)}
              required
              placeholder="Contoh: PIC Warehouse"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded bg-white"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-800 mb-1">
              Deskripsi
            </label>
            <input
              type="text"
              value={newRoleDesc}
              onChange={(e) => setNewRoleDesc(e.target.value)}
              placeholder="Ringkasan tanggung jawab role"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded bg-white"
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={creatingRole}
          className="mt-4 px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white text-sm font-semibold rounded"
        >
          {creatingRole ? "Menyimpan..." : "Tambah Role"}
        </button>
      </form>
    </div>
  );
}
