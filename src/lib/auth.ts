import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import { SignJWT, jwtVerify } from "jose";
import { query } from "@/lib/db";
import { hasPermission, resolveUserPermissions } from "@/lib/permissions";
import { isDepartmentScopedRole } from "@/lib/department-scope";
import type { PermissionCode, SessionUser } from "@/types";

const SESSION_COOKIE_NAME = "she_session";
const FALLBACK_SESSION_SECRET =
  "she-integrated-system-dev-secret-change-in-production";

function getJwtSecret(): Uint8Array {
  const secret =
    process.env.AUTH_SECRET ||
    process.env.JWT_SECRET ||
    FALLBACK_SESSION_SECRET;
  return new TextEncoder().encode(secret);
}

export async function createSessionToken(userId: number): Promise<string> {
  return new SignJWT({ sub: String(userId) })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("12h")
    .sign(getJwtSecret());
}

export async function setSessionCookie(userId: number): Promise<void> {
  const token = await createSessionToken(userId);
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 12,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
}

interface UserDbRow {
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
}

export async function getCurrentUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const verified = await jwtVerify(token, getJwtSecret()).catch(() => null);
  if (!verified) return null;

  const userId = Number(verified.payload.sub);
  if (!Number.isInteger(userId) || userId <= 0) return null;

  const userRes = await query<UserDbRow>(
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
     WHERE u.id = $1`,
    [userId]
  );

  const row = userRes.rows[0];
  if (!row || !row.is_active) return null;

  const permissions = await resolveUserPermissions(
    row.id,
    row.role_id,
    row.role_code
  );
  let departmentIds: number[];
  try {
    const departmentScopeRes = await query<{ department_id: number }>(
      `SELECT department_id
       FROM user_department_scopes
       WHERE user_id = $1
       ORDER BY department_id`,
      [row.id]
    );
    departmentIds = departmentScopeRes.rows.map(
      (scope) => scope.department_id
    );
  } catch (error) {
    const code =
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      typeof error.code === "string"
        ? error.code
        : "";
    if (code !== "42P01" && code !== "42703") {
      throw error;
    }

    console.warn(
      "Department scope schema is unavailable; using the legacy single-department assignment.",
      error
    );
    departmentIds =
      isDepartmentScopedRole(row.role_code) && row.department_id !== null
        ? [row.department_id]
        : [];
  }

  return {
    id: row.id,
    username: row.username,
    fullName: row.full_name,
    email: row.email,
    roleId: row.role_id,
    roleCode: row.role_code,
    roleName: row.role_name,
    departmentId: row.department_id,
    departmentName: row.department_name,
    departmentIds,
    isSuperUser: row.role_code.toUpperCase() === "SUPERUSER",
    permissions,
  };
}

export async function requirePageUser(
  requiredPermission?: PermissionCode
): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  if (requiredPermission && !hasPermission(user, requiredPermission)) {
    redirect("/?forbidden=1");
  }
  return user;
}

export async function requireApiUser(
  requiredPermission?: PermissionCode
): Promise<{ user: SessionUser } | { error: NextResponse }> {
  const user = await getCurrentUser();
  if (!user) {
    return {
      error: NextResponse.json(
        { error: "Sesi tidak valid. Silakan login kembali." },
        { status: 401 }
      ),
    };
  }
  if (requiredPermission && !hasPermission(user, requiredPermission)) {
    return {
      error: NextResponse.json(
        { error: `Akses ditolak. Memerlukan izin: ${requiredPermission}` },
        { status: 403 }
      ),
    };
  }
  return { user };
}
