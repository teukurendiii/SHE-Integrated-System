"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { isDepartmentScopedRole } from "@/lib/department-scope";
import type {
  DepartmentItem,
  PermissionItem,
  RoleItem,
  UserAdminItem,
} from "@/types";

interface UserManagementPanelProps {
  users: UserAdminItem[];
  roles: RoleItem[];
  departments: DepartmentItem[];
  permissions: PermissionItem[];
  isSuperUser: boolean;
}

type OverrideEffect = "ALLOW" | "DENY" | "INHERIT";

export function UserManagementPanel({
  users,
  roles,
  departments,
  permissions,
  isSuperUser,
}: UserManagementPanelProps) {
  const router = useRouter();
  const [message, setMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // State tambah user
  const [username, setUsername] = useState("");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [roleId, setRoleId] = useState<number>(
    roles.find((role) => isSuperUser || !isDepartmentScopedRole(role.code))?.id ??
      roles[0]?.id ??
      0
  );
  const [departmentId, setDepartmentId] = useState<string>("");
  const [departmentIds, setDepartmentIds] = useState<number[]>([]);
  const [creating, setCreating] = useState(false);

  // State edit user & override permission
  const [editingUser, setEditingUser] = useState<UserAdminItem | null>(null);
  const [editFullName, setEditFullName] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editRoleId, setEditRoleId] = useState<number>(0);
  const [editDeptId, setEditDeptId] = useState<string>("");
  const [editDepartmentIds, setEditDepartmentIds] = useState<number[]>([]);
  const [editIsActive, setEditIsActive] = useState<boolean>(true);
  const [editPassword, setEditPassword] = useState("");
  const [editOverrides, setEditOverrides] = useState<
    Record<number, OverrideEffect>
  >({});
  const [savingEdit, setSavingEdit] = useState(false);

  function startEdit(u: UserAdminItem) {
    setEditingUser(u);
    setEditFullName(u.fullName);
    setEditEmail(u.email || "");
    setEditRoleId(u.roleId);
    setEditDeptId(u.departmentId ? String(u.departmentId) : "");
    setEditDepartmentIds(u.departmentIds);
    setEditIsActive(u.isActive);
    setEditPassword("");

    const ovMap: Record<number, OverrideEffect> = {};
    for (const perm of permissions) {
      const found = u.overrides.find((o) => o.permissionId === perm.id);
      ovMap[perm.id] = found ? found.effect : "INHERIT";
    }
    setEditOverrides(ovMap);
    setMessage(null);
  }

  async function handleCreateUser(e: FormEvent) {
    e.preventDefault();
    setMessage(null);
    setCreating(true);
    try {
      const selectedRole = roles.find((role) => role.id === roleId);
      const scopedRole = selectedRole
        ? isDepartmentScopedRole(selectedRole.code)
        : false;
      if (scopedRole && departmentIds.length === 0) {
        setMessage({
          type: "error",
          text: "Pilih minimal satu departemen untuk role PIC.",
        });
        return;
      }

      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username,
          fullName,
          email: email || null,
          password,
          roleId,
          departmentId: scopedRole
            ? departmentIds[0] ?? null
            : departmentId
              ? Number(departmentId)
              : null,
          ...(isSuperUser && scopedRole ? { departmentIds } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessage({
          type: "error",
          text: data.error || "Gagal menambah user",
        });
        return;
      }
      setUsername("");
      setFullName("");
      setEmail("");
      setPassword("");
      setDepartmentIds([]);
      setMessage({ type: "success", text: "User baru berhasil ditambahkan." });
      router.refresh();
    } catch {
      setMessage({ type: "error", text: "Gagal terhubung ke server" });
    } finally {
      setCreating(false);
    }
  }

  async function handleSaveEdit(e: FormEvent) {
    e.preventDefault();
    if (!editingUser) return;
    setMessage(null);
    setSavingEdit(true);

    try {
      const overridesPayload = permissions.map((p) => ({
        permissionId: p.id,
        effect: editOverrides[p.id] || "INHERIT",
      }));
      const scopedRole = isDepartmentScopedRole(editRole?.code || "");
      if (isSuperUser && scopedRole && editDepartmentIds.length === 0) {
        setMessage({
          type: "error",
          text: "Pilih minimal satu departemen untuk role PIC.",
        });
        return;
      }

      const res = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: editingUser.id,
          fullName: editFullName,
          email: editEmail || null,
          roleId: editRoleId,
          departmentId: scopedRole
            ? isSuperUser
              ? editDepartmentIds[0] ?? (editDeptId ? Number(editDeptId) : null)
              : editingUser.departmentId
            : editDeptId
              ? Number(editDeptId)
              : null,
          ...(isSuperUser && scopedRole
            ? { departmentIds: editDepartmentIds }
            : {}),
          isActive: editIsActive,
          newPassword: editPassword || undefined,
          overrides: overridesPayload,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessage({
          type: "error",
          text: data.error || "Gagal menyimpan perubahan user",
        });
        return;
      }
      setEditingUser(null);
      setMessage({
        type: "success",
        text: `Data dan hak akses khusus untuk ${editFullName} berhasil diperbarui.`,
      });
      router.refresh();
    } catch {
      setMessage({ type: "error", text: "Gagal terhubung ke server" });
    } finally {
      setSavingEdit(false);
    }
  }

  const editRole = roles.find((r) => r.id === editRoleId);
  const createRole = roles.find((r) => r.id === roleId);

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

      {editingUser && (
        <form
          onSubmit={handleSaveEdit}
          className="bg-white border-2 border-blue-700 rounded p-5 space-y-5"
        >
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Edit User & Override Hak Akses: {editingUser.username}
              </h2>
              <p className="text-xs text-slate-600">
                Atur role dasar atau berikan pengecualian akses (ALLOW / DENY)
                khusus untuk user ini.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setEditingUser(null)}
              className="px-3 py-1 text-xs border border-slate-300 rounded text-slate-700 bg-white"
            >
              Tutup
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-800 mb-1">
                Nama Lengkap
              </label>
              <input
                type="text"
                value={editFullName}
                onChange={(e) => setEditFullName(e.target.value)}
                required
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded bg-white"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-800 mb-1">
                Role
              </label>
              <select
                value={editRoleId}
                onChange={(e) => setEditRoleId(Number(e.target.value))}
                disabled={
                  !isSuperUser &&
                  isDepartmentScopedRole(editingUser.roleCode)
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded bg-white"
              >
                {roles.map((r) => (
                  <option
                    key={r.id}
                    value={r.id}
                    disabled={
                      !isSuperUser && isDepartmentScopedRole(r.code)
                    }
                  >
                    {r.name} ({r.code})
                  </option>
                ))}
              </select>
            </div>

            <div>
              {isDepartmentScopedRole(editRole?.code || "") ? (
                <>
                  <label className="block text-sm font-medium text-slate-800 mb-1">
                    Scope Departemen PIC
                  </label>
                  {isSuperUser ? (
                    <div className="max-h-32 space-y-1 overflow-y-auto rounded border border-slate-300 bg-white p-2">
                      {departments.map((department) => (
                        <label
                          key={department.id}
                          className="flex items-center gap-2 text-sm text-slate-800"
                        >
                          <input
                            type="checkbox"
                            checked={editDepartmentIds.includes(department.id)}
                            onChange={(event) =>
                              setEditDepartmentIds((current) =>
                                event.target.checked
                                  ? [...current, department.id]
                                  : current.filter((id) => id !== department.id)
                              )
                            }
                          />
                          {department.code} - {department.name}
                        </label>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-slate-700">
                      {editingUser.departmentNames.join(", ") ||
                        editingUser.departmentName ||
                        "Belum ditetapkan"}
                      <span className="mt-1 block text-xs text-slate-500">
                        Scope hanya dapat diubah oleh SuperUser.
                      </span>
                    </p>
                  )}
                </>
              ) : (
                <>
                  <label className="block text-sm font-medium text-slate-800 mb-1">
                    Departemen
                  </label>
                  <select
                    value={editDeptId}
                    onChange={(e) => setEditDeptId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded bg-white"
                  >
                    <option value="">Tidak Terikat Departemen</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.code} - {d.name}
                      </option>
                    ))}
                  </select>
                </>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-800 mb-1">
                Email
              </label>
              <input
                type="email"
                value={editEmail}
                onChange={(e) => setEditEmail(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded bg-white"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-800 mb-1">
                Reset Password (kosongkan jika tetap)
              </label>
              <input
                type="password"
                value={editPassword}
                onChange={(e) => setEditPassword(e.target.value)}
                minLength={8}
                maxLength={72}
                pattern="(?=.*[A-Z])(?=.*[a-z])(?=.*[0-9]).{8,72}"
                title="Minimal 8 karakter, termasuk huruf besar, huruf kecil, dan angka."
                placeholder="Minimal 8 karakter"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded bg-white"
              />
              <p className="mt-1 text-xs text-slate-500">
                Minimal 8 karakter, termasuk huruf besar, huruf kecil, dan angka.
              </p>
            </div>

            <div className="flex items-end pb-2">
              <label className="inline-flex items-center gap-2 text-sm text-slate-800">
                <input
                  type="checkbox"
                  checked={editIsActive}
                  onChange={(e) => setEditIsActive(e.target.checked)}
                  className="h-4 w-4 border-slate-300 rounded"
                />
                Akun Aktif
              </label>
            </div>
          </div>

          {editRole?.code !== "SUPERUSER" && (
            <div>
              <h3 className="text-sm font-bold text-slate-900 mb-2">
                Override Hak Akses Khusus User Ini
              </h3>
              <div className="border border-slate-300 rounded overflow-hidden">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 uppercase text-slate-600">
                    <tr>
                      <th className="px-3 py-2">Modul</th>
                      <th className="px-3 py-2">Fitur / Aksi</th>
                      <th className="px-3 py-2">Default Role</th>
                      <th className="px-3 py-2">Aturan User Ini</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {permissions.map((perm) => {
                      const roleAllows =
                        editRole?.allowedPermissionIds.includes(perm.id) ??
                        false;
                      return (
                        <tr key={perm.id}>
                          <td className="px-3 py-2 font-semibold text-slate-700">
                            {perm.module}
                          </td>
                          <td className="px-3 py-2">
                            <div className="font-medium text-slate-900">
                              {perm.label}
                            </div>
                            <div className="text-slate-500">{perm.code}</div>
                          </td>
                          <td className="px-3 py-2">
                            <span
                              className={`px-2 py-0.5 rounded border font-semibold ${
                                roleAllows
                                  ? "bg-emerald-50 text-emerald-800 border-emerald-300"
                                  : "bg-slate-100 text-slate-600 border-slate-300"
                              }`}
                            >
                              {roleAllows ? "DIIZINKAN" : "TIDAK"}
                            </span>
                          </td>
                          <td className="px-3 py-2">
                            <select
                              value={editOverrides[perm.id] || "INHERIT"}
                              onChange={(e) =>
                                setEditOverrides((prev) => ({
                                  ...prev,
                                  [perm.id]: e.target.value as OverrideEffect,
                                }))
                              }
                              className="px-2 py-1 border border-slate-300 rounded bg-white text-slate-900"
                            >
                              <option value="INHERIT">
                                Ikuti Role (Default)
                              </option>
                              <option value="ALLOW">
                                Izinkan Khusus (ALLOW)
                              </option>
                              <option value="DENY">
                                Tolak Khusus (DENY)
                              </option>
                            </select>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="flex gap-2">
            <button
              type="submit"
              disabled={savingEdit}
              className="px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold rounded"
            >
              {savingEdit ? "Menyimpan..." : "Simpan Perubahan User"}
            </button>
            <button
              type="button"
              onClick={() => setEditingUser(null)}
              className="px-4 py-2 bg-white border border-slate-300 text-slate-700 text-sm rounded"
            >
              Batal
            </button>
          </div>
        </form>
      )}

      {/* Daftar User */}
      <div className="bg-white border border-slate-300 rounded overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50">
          <h2 className="text-sm font-bold text-slate-900">
            Daftar User Sistem ({users.length})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-600">
              <tr>
                <th className="px-4 py-2.5">Username</th>
                <th className="px-4 py-2.5">Nama Lengkap</th>
                <th className="px-4 py-2.5">Role</th>
                <th className="px-4 py-2.5">Departemen</th>
                <th className="px-4 py-2.5">Override Izin</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {users.map((u) => (
                <tr key={u.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 font-semibold text-slate-900">
                    {u.username}
                  </td>
                  <td className="px-4 py-2.5 text-slate-800">{u.fullName}</td>
                  <td className="px-4 py-2.5 text-slate-700">{u.roleName}</td>
                  <td className="px-4 py-2.5 text-slate-700">
                    {u.departmentNames.join(", ") || u.departmentName || "-"}
                  </td>
                  <td className="px-4 py-2.5 text-xs text-slate-700">
                    {u.overrides.length === 0
                      ? "Ikuti Role"
                      : `${u.overrides.length} pengecualian`}
                  </td>
                  <td className="px-4 py-2.5">
                    <span
                      className={`px-2 py-0.5 text-xs font-semibold rounded border ${
                        u.isActive
                          ? "bg-emerald-50 text-emerald-800 border-emerald-300"
                          : "bg-slate-100 text-slate-600 border-slate-300"
                      }`}
                    >
                      {u.isActive ? "AKTIF" : "NONAKTIF"}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => startEdit(u)}
                      className="px-2.5 py-1 text-xs font-medium bg-white hover:bg-slate-100 border border-slate-300 rounded text-slate-800"
                    >
                      Edit & Atur Izin
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Form Tambah User */}
      <form
        onSubmit={handleCreateUser}
        className="bg-white border border-slate-300 rounded p-5"
      >
        <h2 className="text-sm font-bold text-slate-900 pb-3 mb-4 border-b border-slate-200">
          Tambah User Baru
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-800 mb-1">
              Username <span className="text-red-600">*</span>
            </label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              placeholder="Contoh: whs.pic"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded bg-white"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-800 mb-1">
              Nama Lengkap <span className="text-red-600">*</span>
            </label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded bg-white"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-800 mb-1">
              Email
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded bg-white"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-800 mb-1">
              Password Awal <span className="text-red-600">*</span>
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={8}
              maxLength={72}
              pattern="(?=.*[A-Z])(?=.*[a-z])(?=.*[0-9]).{8,72}"
              title="Minimal 8 karakter, termasuk huruf besar, huruf kecil, dan angka."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded bg-white"
            />
            <p className="mt-1 text-xs text-slate-500">
              Minimal 8 karakter, termasuk huruf besar, huruf kecil, dan angka.
            </p>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-800 mb-1">
              Role <span className="text-red-600">*</span>
            </label>
            <select
              value={roleId}
              onChange={(e) => setRoleId(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded bg-white"
            >
              {roles.map((r) => (
                <option
                  key={r.id}
                  value={r.id}
                  disabled={
                    !isSuperUser && isDepartmentScopedRole(r.code)
                  }
                >
                  {r.name} ({r.code})
                </option>
              ))}
            </select>
          </div>
          <div>
            {isDepartmentScopedRole(createRole?.code || "") ? (
              <>
                <label className="block text-sm font-medium text-slate-800 mb-1">
                  Scope Departemen PIC
                </label>
                <div className="max-h-32 space-y-1 overflow-y-auto rounded border border-slate-300 bg-white p-2">
                  {departments.map((department) => (
                    <label
                      key={department.id}
                      className="flex items-center gap-2 text-sm text-slate-800"
                    >
                      <input
                        type="checkbox"
                        checked={departmentIds.includes(department.id)}
                        onChange={(event) =>
                          setDepartmentIds((current) =>
                            event.target.checked
                              ? [...current, department.id]
                              : current.filter((id) => id !== department.id)
                          )
                        }
                      />
                      {department.code} - {department.name}
                    </label>
                  ))}
                </div>
              </>
            ) : (
              <>
                <label className="block text-sm font-medium text-slate-800 mb-1">
                  Departemen
                </label>
                <select
                  value={departmentId}
                  onChange={(e) => setDepartmentId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded bg-white"
                >
                  <option value="">Tidak Terikat Departemen</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.code} - {d.name}
                    </option>
                  ))}
                </select>
              </>
            )}
          </div>
        </div>
        <button
          type="submit"
          disabled={creating}
          className="mt-4 px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold rounded"
        >
          {creating ? "Menyimpan..." : "Tambah User"}
        </button>
      </form>
    </div>
  );
}
