import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth";
import { query, withTransaction } from "@/lib/db";
import { listUsersWithOverrides } from "@/lib/queries/admin";
import { passwordSchema } from "@/lib/validation/password";

const createUserSchema = z.object({
  username: z.string().trim().min(3).max(50),
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().optional().nullable().or(z.literal("")),
  password: passwordSchema,
  roleId: z.coerce.number().int().positive(),
  departmentId: z.coerce.number().int().positive().optional().nullable(),
});

const updateUserSchema = z.object({
  userId: z.coerce.number().int().positive(),
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().optional().nullable().or(z.literal("")),
  roleId: z.coerce.number().int().positive(),
  departmentId: z.coerce.number().int().positive().optional().nullable(),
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
    const hash = await bcrypt.hash(data.password, 10);

    const res = await query<{ id: number }>(
      `INSERT INTO users (username, full_name, email, password_hash, role_id, department_id)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id`,
      [
        data.username.toLowerCase(),
        data.fullName,
        data.email || null,
        hash,
        data.roleId,
        data.departmentId || null,
      ]
    );

    return NextResponse.json({ id: res.rows[0].id }, { status: 201 });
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
          data.departmentId || null,
          data.isActive,
          passwordHash,
          data.userId,
        ]
      );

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
