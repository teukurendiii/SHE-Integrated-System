import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth";
import { query, withTransaction } from "@/lib/db";
import {
  listPermissions,
  listRolesWithPermissions,
} from "@/lib/queries/admin";

const createRoleSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2)
    .max(50)
    .regex(/^[A-Z0-9_]+$/, "Kode role hanya huruf kapital, angka, dan underscore"),
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(300).optional().nullable(),
});

const updateRolePermsSchema = z.object({
  roleId: z.coerce.number().int().positive(),
  permissionIds: z.array(z.coerce.number().int().positive()),
});

export async function GET() {
  const auth = await requireApiUser("admin.roles_permissions");
  if ("error" in auth) return auth.error;

  const [roles, permissions] = await Promise.all([
    listRolesWithPermissions(),
    listPermissions(),
  ]);

  return NextResponse.json({ roles, permissions });
}

export async function POST(request: NextRequest) {
  const auth = await requireApiUser("admin.roles_permissions");
  if ("error" in auth) return auth.error;

  try {
    const body = await request.json();
    const parsed = createRoleSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Data role tidak valid" },
        { status: 400 }
      );
    }

    const { code, name, description } = parsed.data;
    const res = await query<{ id: number }>(
      `INSERT INTO roles (code, name, description, is_system)
       VALUES ($1, $2, $3, false)
       RETURNING id`,
      [code, name, description || null]
    );

    return NextResponse.json({ id: res.rows[0].id }, { status: 201 });
  } catch (err: unknown) {
    const pgErr = err as { code?: string };
    if (pgErr?.code === "23505") {
      return NextResponse.json(
        { error: "Kode role sudah digunakan" },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: "Gagal membuat role" }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  const auth = await requireApiUser("admin.roles_permissions");
  if ("error" in auth) return auth.error;

  try {
    const body = await request.json();
    const parsed = updateRolePermsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Payload matriks permission tidak valid" },
        { status: 400 }
      );
    }

    const { roleId, permissionIds } = parsed.data;

    const roleRes = await query<{ id: number; code: string }>(
      "SELECT id, code FROM roles WHERE id = $1",
      [roleId]
    );
    const role = roleRes.rows[0];
    if (!role) {
      return NextResponse.json({ error: "Role tidak ditemukan" }, { status: 404 });
    }
    if (role.code === "SUPERUSER") {
      return NextResponse.json(
        { error: "Hak akses role SUPERUSER selalu penuh dan tidak dapat dikurangi." },
        { status: 400 }
      );
    }

    await withTransaction(async (client) => {
      const allPerms = await client.query<{ id: number }>(
        "SELECT id FROM permissions"
      );
      const allowedSet = new Set(permissionIds);

      for (const perm of allPerms.rows) {
        await client.query(
          `INSERT INTO role_permissions (role_id, permission_id, is_allowed, updated_at)
           VALUES ($1, $2, $3, NOW())
           ON CONFLICT (role_id, permission_id) DO UPDATE
             SET is_allowed = EXCLUDED.is_allowed,
                 updated_at = NOW()`,
          [roleId, perm.id, allowedSet.has(perm.id)]
        );
      }
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Update role permissions error:", err);
    return NextResponse.json(
      { error: "Gagal menyimpan hak akses role" },
      { status: 500 }
    );
  }
}
