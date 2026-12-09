import { query } from "@/lib/db";
import type {
  PermissionCode,
  PermissionItem,
  RoleItem,
  UserAdminItem,
} from "@/types";

export async function listPermissions(): Promise<PermissionItem[]> {
  const res = await query<{
    id: number;
    code: PermissionCode;
    module: string;
    action_type: string;
    label: string;
    description: string | null;
    sort_order: number;
  }>(
    `SELECT id, code, module, action_type, label, description, sort_order
     FROM permissions
     ORDER BY sort_order ASC, id ASC`
  );

  return res.rows.map((r) => ({
    id: r.id,
    code: r.code,
    module: r.module,
    actionType: r.action_type,
    label: r.label,
    description: r.description,
    sortOrder: r.sort_order,
  }));
}

export async function listRolesWithPermissions(): Promise<RoleItem[]> {
  const rolesRes = await query<{
    id: number;
    code: string;
    name: string;
    description: string | null;
    is_system: boolean;
  }>(
    `SELECT id, code, name, description, is_system
     FROM roles
     ORDER BY id ASC`
  );

  const rpRes = await query<{ role_id: number; permission_id: number }>(
    `SELECT role_id, permission_id
     FROM role_permissions
     WHERE is_allowed = true`
  );

  const byRole = new Map<number, number[]>();
  for (const row of rpRes.rows) {
    const arr = byRole.get(row.role_id) || [];
    arr.push(row.permission_id);
    byRole.set(row.role_id, arr);
  }

  return rolesRes.rows.map((r) => ({
    id: r.id,
    code: r.code,
    name: r.name,
    description: r.description,
    isSystem: r.is_system,
    allowedPermissionIds: byRole.get(r.id) || [],
  }));
}

export async function listUsersWithOverrides(): Promise<UserAdminItem[]> {
  const usersRes = await query<{
    id: number;
    username: string;
    full_name: string;
    email: string | null;
    role_id: number;
    role_code: string;
    role_name: string;
    department_id: number | null;
    department_name: string | null;
    is_active: boolean;
  }>(
    `SELECT
       u.id,
       u.username,
       u.full_name,
       u.email,
       u.role_id,
       r.code AS role_code,
       r.name AS role_name,
       u.department_id,
       d.name AS department_name,
       u.is_active
     FROM users u
     JOIN roles r ON r.id = u.role_id
     LEFT JOIN departments d ON d.id = u.department_id
     ORDER BY u.id ASC`
  );

  const overridesRes = await query<{
    user_id: number;
    permission_id: number;
    permission_code: PermissionCode;
    effect: "ALLOW" | "DENY";
  }>(
    `SELECT
       uo.user_id,
       uo.permission_id,
       p.code AS permission_code,
       uo.effect
     FROM user_permission_overrides uo
     JOIN permissions p ON p.id = uo.permission_id`
  );
  const departmentScopesRes = await query<{
    user_id: number;
    department_id: number;
    department_name: string;
  }>(
    `SELECT uds.user_id, uds.department_id, d.name AS department_name
     FROM user_department_scopes uds
     JOIN departments d ON d.id = uds.department_id
     ORDER BY d.name`
  );

  const overridesByUser = new Map<
    number,
    Array<{
      permissionId: number;
      permissionCode: PermissionCode;
      effect: "ALLOW" | "DENY";
    }>
  >();
  const departmentScopesByUser = new Map<
    number,
    Array<{ id: number; name: string }>
  >();

  for (const row of departmentScopesRes.rows) {
    const assigned = departmentScopesByUser.get(row.user_id) || [];
    assigned.push({ id: row.department_id, name: row.department_name });
    departmentScopesByUser.set(row.user_id, assigned);
  }

  for (const row of overridesRes.rows) {
    const arr = overridesByUser.get(row.user_id) || [];
    arr.push({
      permissionId: row.permission_id,
      permissionCode: row.permission_code,
      effect: row.effect,
    });
    overridesByUser.set(row.user_id, arr);
  }

  return usersRes.rows.map((u) => {
    const assigned = departmentScopesByUser.get(u.id) || [];

    return {
      id: u.id,
      username: u.username,
      fullName: u.full_name,
      email: u.email,
      roleId: u.role_id,
      roleCode: u.role_code,
      roleName: u.role_name,
      departmentId: u.department_id,
      departmentName: u.department_name,
      departmentIds: assigned.map((scope) => scope.id),
      departmentNames: assigned.map((scope) => scope.name),
      isActive: u.is_active,
      overrides: overridesByUser.get(u.id) || [],
    };
  });
}
