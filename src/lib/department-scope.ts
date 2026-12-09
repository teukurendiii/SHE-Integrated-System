import type { SessionUser } from "@/types";

const PRODUCTION_PIC_ROLES = new Set(["PIC_PRODUKSI", "DEPT_PIC"]);
const SHE_PIC_ROLES = new Set(["PIC_SHE", "SHE_PIC"]);

export function isDepartmentScopedRole(roleCode: string): boolean {
  const normalizedRoleCode = roleCode.toUpperCase();
  return (
    PRODUCTION_PIC_ROLES.has(normalizedRoleCode) ||
    SHE_PIC_ROLES.has(normalizedRoleCode)
  );
}

export function isProductionPicRole(roleCode: string): boolean {
  return PRODUCTION_PIC_ROLES.has(roleCode.toUpperCase());
}

export function getDepartmentScope(
  user: SessionUser
): number[] | undefined {
  return isDepartmentScopedRole(user.roleCode) ? user.departmentIds : undefined;
}

export function canAccessDepartment(
  user: SessionUser,
  departmentId: number
): boolean {
  const scope = getDepartmentScope(user);
  return scope === undefined || scope.includes(departmentId);
}
