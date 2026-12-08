import { query } from "@/lib/db";
import type { PermissionCode, SessionUser } from "@/types";

export async function resolveUserPermissions(
  userId: number,
  roleId: number,
  roleCode: string
): Promise<PermissionCode[]> {
  if (roleCode === "SUPERUSER") {
    const allRes = await query<{ code: PermissionCode }>(
      "SELECT code FROM permissions ORDER BY sort_order ASC"
    );
    return allRes.rows.map((r) => r.code);
  }

  const res = await query<{ code: PermissionCode; is_allowed: boolean }>(
    `SELECT
       p.code,
       CASE
         WHEN uo.effect = 'ALLOW' THEN true
         WHEN uo.effect = 'DENY' THEN false
         ELSE COALESCE(rp.is_allowed, false)
       END AS is_allowed
     FROM permissions p
     LEFT JOIN role_permissions rp
       ON rp.permission_id = p.id AND rp.role_id = $1
     LEFT JOIN user_permission_overrides uo
       ON uo.permission_id = p.id AND uo.user_id = $2
     ORDER BY p.sort_order ASC`,
    [roleId, userId]
  );

  return res.rows.filter((r) => r.is_allowed).map((r) => r.code);
}

export function hasPermission(
  user: SessionUser | null | undefined,
  permission: PermissionCode
): boolean {
  if (!user) return false;
  if (user.isSuperUser) return true;
  return user.permissions.includes(permission);
}

export function hasAnyPermission(
  user: SessionUser | null | undefined,
  permissions: PermissionCode[]
): boolean {
  if (!user) return false;
  if (user.isSuperUser) return true;
  return permissions.some((p) => user.permissions.includes(p));
}
