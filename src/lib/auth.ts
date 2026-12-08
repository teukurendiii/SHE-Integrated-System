import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import { SignJWT, jwtVerify } from "jose";
import { query } from "@/lib/db";
import { hasPermission, resolveUserPermissions } from "@/lib/permissions";
import type { PermissionCode, SessionUser } from "@/types";

const SESSION_COOKIE_NAME = "she_session";

function getJwtSecret(): Uint8Array {
  const secret =
    process.env.AUTH_SECRET ||
    "she-integrated-system-dev-secret-change-in-production";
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

  try {
    const verified = await jwtVerify(token, getJwtSecret());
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
      isSuperUser: row.role_code === "SUPERUSER",
      permissions,
    };
  } catch {
    return null;
  }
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
