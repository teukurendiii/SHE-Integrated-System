import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth";
import { query, withTransaction } from "@/lib/db";
import { listUsersWithOverrides } from "@/lib/queries/admin";
import { passwordSchema } from "@/lib/validation/password";
import { isDepartmentScopedRole } from "@/lib/department-scope";

const departmentIdsSchema = z
  .array(z.coerce.number().int().positive())
  .max(100)
  .refine((ids) => new Set(ids).size === ids.length);

const createUserSchema = z.object({
  username: z.string().trim().min(3).max(50),
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().optional().nullable().or(z.literal("")),
  password: passwordSchema,
  roleId: z.coerce.number().int().positive(),
  departmentId: z.coerce.number().int().positive().optional().nullable(),
  departmentIds: departmentIdsSchema.optional(),
});

const updateUserSchema = z.object({
  userId: z.coerce.number().int().positive(),
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().optional().nullable().or(z.literal("")),
  roleId: z.coerce.number().int().positive(),
  departmentId: z.coerce.number().int().positive().optional().nullable(),
  departmentIds: departmentIdsSchema.optional(),
  isActive: z.boolean(),
  newPassword: passwordSchema.optional().or(z.literal("")),
  overrides: z
    .array(
      z.object({
        permissionId: z.coerce.number().int().positive(),
        effect: z.enum(["ALLOW", "DENY", "INHERIT"]),
      })
    )
    .optional(),
});

export async function GET() {
  const auth = await requireApiUser("admin.users");
  if ("error" in auth) return auth.error;

  const users = await listUsersWithOverrides();
  return NextResponse.json({ users });
}

export async function POST(request: NextRequest) {
  const auth = await requireApiUser("admin.users");
  if ("error" in auth) return auth.error;

  try {
    const body = await request.json();
    const parsed = createUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Data user tidak valid" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const roleRes = await query<{ code: string }>(
      "SELECT code FROM roles WHERE id = $1",
      [data.roleId]
    );
    const roleCode = roleRes.rows[0]?.code;
    if (!roleCode) {
      return NextResponse.json({ error: "Role tidak ditemukan" }, { status: 400 });
    }

    const isScopedRole = isDepartmentScopedRole(roleCode);
    if (
      !auth.user.isSuperUser &&
      (isScopedRole || data.departmentIds !== undefined)
    ) {
      return NextResponse.json(
        { error: "Hanya SuperUser yang dapat menetapkan scope departemen PIC." },
        { status: 403 }
      );
    }
    if (!isScopedRole && data.departmentIds?.length) {
      return NextResponse.json(
        { error: "Scope multi-departemen hanya berlaku untuk role PIC." },
        { status: 400 }
      );
    }

    const departmentIds = isScopedRole
      ? data.departmentIds ?? (data.departmentId ? [data.departmentId] : [])
      : [];
    if (isScopedRole && departmentIds.length === 0) {
      return NextResponse.json(
        { error: "Pilih minimal satu departemen untuk role PIC." },
        { status: 400 }
      );
    }
    if (departmentIds.length) {
      const departmentRes = await query<{ id: number }>(
        `SELECT id FROM departments
         WHERE is_active = true AND id = ANY($1::int[])`,
        [departmentIds]
      );
      if (departmentRes.rows.length !== departmentIds.length) {
        return NextResponse.json(
          { error: "Satu atau lebih departemen tidak ditemukan atau tidak aktif." },
          { status: 400 }
        );
      }
    }

    const hash = await bcrypt.hash(data.password, 10);

    const userId = await withTransaction(async (client) => {
      const res = await client.query<{ id: number }>(
        `INSERT INTO users (username, full_name, email, password_hash, role_id, department_id)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id`,
        [
          data.username.toLowerCase(),
          data.fullName,
          data.email || null,
          hash,
          data.roleId,
          isScopedRole ? departmentIds[0] : data.departmentId || null,
        ]
      );
      const id = res.rows[0].id;
      for (const departmentId of departmentIds) {
        await client.query(
          `INSERT INTO user_department_scopes (user_id, department_id, assigned_by)
           VALUES ($1, $2, $3)`,
          [id, departmentId, auth.user.id]
        );
      }
      return id;
    });

    return NextResponse.json({ id: userId }, { status: 201 });
  } catch (err: unknown) {
    const pgErr = err as { code?: string };
    if (pgErr?.code === "23505") {
      return NextResponse.json(
        { error: "Username atau email sudah digunakan" },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: "Gagal menambah user" }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  const auth = await requireApiUser("admin.users");
  if ("error" in auth) return auth.error;

  try {
    const body = await request.json();
    const parsed = updateUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Data update user tidak valid" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    if (data.userId === auth.user.id && !data.isActive) {
      return NextResponse.json(
        { error: "Anda tidak dapat menonaktifkan akun Anda sendiri." },
        { status: 400 }
      );
    }

    const [existingRes, targetRoleRes] = await Promise.all([
      query<{
        role_id: number;
        role_code: string;
        department_id: number | null;
      }>(
        `SELECT u.role_id, r.code AS role_code, u.department_id
         FROM users u JOIN roles r ON r.id = u.role_id
         WHERE u.id = $1`,
        [data.userId]
      ),
      query<{ code: string }>("SELECT code FROM roles WHERE id = $1", [
        data.roleId,
      ]),
    ]);
    const existing = existingRes.rows[0];
    const targetRoleCode = targetRoleRes.rows[0]?.code;
    if (!existing) {
      return NextResponse.json({ error: "User tidak ditemukan" }, { status: 404 });
    }
    if (!targetRoleCode) {
      return NextResponse.json({ error: "Role tidak ditemukan" }, { status: 400 });
    }

    const currentIsScopedRole = isDepartmentScopedRole(existing.role_code);
    const targetIsScopedRole = isDepartmentScopedRole(targetRoleCode);
    if (
      !auth.user.isSuperUser &&
      (data.departmentIds !== undefined ||
        ((currentIsScopedRole || targetIsScopedRole) &&
          (data.roleId !== existing.role_id ||
            (data.departmentId ?? null) !== existing.department_id)))
    ) {
      return NextResponse.json(
        { error: "Hanya SuperUser yang dapat mengubah scope departemen PIC." },
        { status: 403 }
      );
    }
    if (!targetIsScopedRole && data.departmentIds?.length) {
      return NextResponse.json(
        { error: "Scope multi-departemen hanya berlaku untuk role PIC." },
        { status: 400 }
      );
    }

    let departmentIds: number[] = [];
    if (targetIsScopedRole) {
      if (data.departmentIds !== undefined) {
        departmentIds = data.departmentIds;
      } else if (currentIsScopedRole) {
        const existingScopes = await query<{ department_id: number }>(
          `SELECT department_id FROM user_department_scopes
           WHERE user_id = $1 ORDER BY department_id`,
          [data.userId]
        );
        departmentIds = existingScopes.rows.length
          ? existingScopes.rows.map((scope) => scope.department_id)
          : existing.department_id
            ? [existing.department_id]
            : [];
      } else if (data.departmentId) {
        departmentIds = [data.departmentId];
      }
      if (departmentIds.length === 0) {
        return NextResponse.json(
          { error: "Pilih minimal satu departemen untuk role PIC." },
          { status: 400 }
        );
      }
      const departmentRes = await query<{ id: number }>(
        `SELECT id FROM departments
         WHERE is_active = true AND id = ANY($1::int[])`,
        [departmentIds]
      );
      if (departmentRes.rows.length !== departmentIds.length) {
        return NextResponse.json(
          { error: "Satu atau lebih departemen tidak ditemukan atau tidak aktif." },
          { status: 400 }
        );
      }
    }

    const passwordHash = data.newPassword
      ? await bcrypt.hash(data.newPassword, 10)
      : null;

    await withTransaction(async (client) => {
      await client.query(
        `UPDATE users
         SET
           full_name = $1,
           email = $2,
           role_id = $3,
           department_id = $4,
           is_active = $5,
           password_hash = COALESCE($6, password_hash),
           updated_at = NOW()
         WHERE id = $7`,
        [
          data.fullName,
          data.email || null,
          data.roleId,
          targetIsScopedRole
            ? data.departmentIds !== undefined || !currentIsScopedRole
              ? departmentIds[0]
              : existing.department_id
            : data.departmentId || null,
          data.isActive,
          passwordHash,
          data.userId,
        ]
      );

      if (targetIsScopedRole && data.departmentIds !== undefined) {
        await client.query(
          "DELETE FROM user_department_scopes WHERE user_id = $1",
          [data.userId]
        );
        for (const departmentId of departmentIds) {
          await client.query(
            `INSERT INTO user_department_scopes (user_id, department_id, assigned_by)
             VALUES ($1, $2, $3)`,
            [data.userId, departmentId, auth.user.id]
          );
        }
      } else if (targetIsScopedRole && !currentIsScopedRole) {
        for (const departmentId of departmentIds) {
          await client.query(
            `INSERT INTO user_department_scopes (user_id, department_id, assigned_by)
             VALUES ($1, $2, $3)`,
            [data.userId, departmentId, auth.user.id]
          );
        }
      } else if (!targetIsScopedRole && currentIsScopedRole) {
        await client.query(
          "DELETE FROM user_department_scopes WHERE user_id = $1",
          [data.userId]
        );
      }

      if (data.overrides) {
        for (const ov of data.overrides) {
          if (ov.effect === "INHERIT") {
            await client.query(
              `DELETE FROM user_permission_overrides
               WHERE user_id = $1 AND permission_id = $2`,
              [data.userId, ov.permissionId]
            );
          } else {
            await client.query(
              `INSERT INTO user_permission_overrides
                 (user_id, permission_id, effect, updated_by, updated_at)
               VALUES ($1, $2, $3, $4, NOW())
               ON CONFLICT (user_id, permission_id) DO UPDATE
                 SET effect = EXCLUDED.effect,
                     updated_by = EXCLUDED.updated_by,
                     updated_at = NOW()`,
              [data.userId, ov.permissionId, ov.effect, auth.user.id]
            );
          }
        }
      }
    });

    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    const pgErr = err as { code?: string };
    if (pgErr?.code === "23505") {
      return NextResponse.json(
        { error: "Email sudah digunakan user lain" },
        { status: 409 }
      );
    }
    console.error("Update user error:", err);
    return NextResponse.json(
      { error: "Gagal memperbarui user" },
      { status: 500 }
    );
  }
}
