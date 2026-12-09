import { NextRequest, NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth";
import {
  canAccessDepartment,
  getDepartmentScope,
} from "@/lib/department-scope";
import { query, withTransaction } from "@/lib/db";
import { getDeviceById } from "@/lib/queries/devices";
import { findOrCreateOperationalLocation } from "@/lib/queries/locations";
import { getDeviceCategories } from "@/lib/queries/master";
import {
  devicePayloadSchema,
  validateCategoryAttributes,
} from "@/lib/validation/device";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser("device.view");
  if ("error" in auth) return auth.error;

  const { id } = await context.params;
  const deviceId = Number(id);
  if (!Number.isInteger(deviceId) || deviceId <= 0) {
    return NextResponse.json({ error: "ID device tidak valid" }, { status: 400 });
  }

  const departmentScope = getDepartmentScope(auth.user);
  const device = await getDeviceById(deviceId, departmentScope);
  if (!device) {
    if (departmentScope !== undefined) {
      return NextResponse.json(
        { error: "Anda tidak memiliki akses ke departemen device ini." },
        { status: 403 }
      );
    }
    return NextResponse.json({ error: "Device tidak ditemukan" }, { status: 404 });
  }

  return NextResponse.json({ device });
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser("device.update");
  if ("error" in auth) return auth.error;

  const { id } = await context.params;
  const deviceId = Number(id);
  if (!Number.isInteger(deviceId) || deviceId <= 0) {
    return NextResponse.json({ error: "ID device tidak valid" }, { status: 400 });
  }

  try {
    const departmentScope = getDepartmentScope(auth.user);
    const existing = await getDeviceById(deviceId, departmentScope);
    if (!existing) {
      if (departmentScope !== undefined) {
        return NextResponse.json(
          { error: "Anda tidak memiliki akses ke departemen device ini." },
          { status: 403 }
        );
      }
      return NextResponse.json({ error: "Device tidak ditemukan" }, { status: 404 });
    }

    const body = await request.json();
    const parsed = devicePayloadSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Data device tidak valid" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    if (!canAccessDepartment(auth.user, data.departmentId)) {
      return NextResponse.json(
        { error: "Anda tidak dapat memindahkan device ke departemen lain." },
        { status: 403 }
      );
    }
    const categories = await getDeviceCategories(false);
    const category = categories.find((c) => c.id === data.categoryId);
    if (!category) {
      return NextResponse.json(
        { error: "Kategori device tidak ditemukan" },
        { status: 400 }
      );
    }

    if (category.code === "EYEWASH" && !["Standing", "Portable"].includes(data.deviceType)) {
      return NextResponse.json(
        { error: "Jenis eyewash harus Standing atau Portable." },
        { status: 400 }
      );
    }

    const departmentRes = await query<{ id: number }>(
      `SELECT id FROM departments WHERE id = $1`,
      [data.departmentId]
    );
    if (!departmentRes.rows[0]) {
      return NextResponse.json(
        { error: "Departemen tidak ditemukan atau tidak aktif." },
        { status: 400 }
      );
    }

    const attrCheck = validateCategoryAttributes(
      category.attributes,
      data.attributes
    );
    if (!attrCheck.ok) {
      return NextResponse.json({ error: attrCheck.error }, { status: 400 });
    }

    await withTransaction(async (client) => {
      const homeLocation = await findOrCreateOperationalLocation(
        client,
        data.homeLocationName,
        data.departmentId
      );
      await client.query(
        `UPDATE devices
         SET
           device_code = $1,
           category_id = $2,
           department_id = $3,
           device_type = $4,
           brand = $5,
           home_location_id = $6,
           home_location_text = $7,
           status = $8,
           is_spare_pool = $9,
           attributes = $10::jsonb,
           expired_at = $11,
           notes = $12,
           updated_at = NOW()
         WHERE id = $13`,
        [
          data.deviceCode.toUpperCase(),
          data.categoryId,
          data.departmentId,
          data.deviceType,
          category.code === "EYEWASH" ? null : data.brand || null,
          homeLocation.id,
          data.homeLocationName,
          data.status,
          category.code === "APAR" && data.isSparePool,
          JSON.stringify(attrCheck.attributes),
          category.code === "APAR" ? data.expiredAt || null : null,
          data.notes || null,
          deviceId,
        ]
      );
    });

    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    const pgErr = err as { code?: string };
    if (pgErr?.code === "23505") {
      return NextResponse.json(
        { error: "Nomor unik device sudah digunakan unit lain." },
        { status: 409 }
      );
    }
    console.error("Update device error:", err);
    return NextResponse.json(
      { error: "Gagal memperbarui device" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser("device.delete");
  if ("error" in auth) return auth.error;

  const { id } = await context.params;
  const deviceId = Number(id);
  if (!Number.isInteger(deviceId) || deviceId <= 0) {
    return NextResponse.json({ error: "ID device tidak valid" }, { status: 400 });
  }

  const departmentScope = getDepartmentScope(auth.user);
  const existing = await getDeviceById(deviceId, departmentScope);
  if (!existing) {
    if (departmentScope !== undefined) {
      return NextResponse.json(
        { error: "Anda tidak memiliki akses ke departemen device ini." },
        { status: 403 }
      );
    }
    return NextResponse.json({ error: "Device tidak ditemukan" }, { status: 404 });
  }

  if (existing.replacedByDeviceCode) {
    return NextResponse.json(
      {
        error: `Unit sedang digantikan sementara oleh ${existing.replacedByDeviceCode}. Kembalikan unit terlebih dahulu.`,
      },
      { status: 400 }
    );
  }

  await query(
    `UPDATE devices
     SET status = 'SCRAPPED',
         replacing_device_id = NULL,
         updated_at = NOW()
     WHERE id = $1`,
    [deviceId]
  );

  return NextResponse.json({ ok: true });
}
