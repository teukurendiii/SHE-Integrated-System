import { NextRequest, NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth";
import {
  canAccessDepartment,
  getDepartmentScope,
} from "@/lib/department-scope";
import { query, withTransaction } from "@/lib/db";
import { listDevices } from "@/lib/queries/devices";
import { findOrCreateOperationalLocation } from "@/lib/queries/locations";
import { getDeviceCategories } from "@/lib/queries/master";
import {
  devicePayloadSchema,
  validateCategoryAttributes,
} from "@/lib/validation/device";
import type { DeviceStatus } from "@/types";

export async function GET(request: NextRequest) {
  const auth = await requireApiUser("device.view");
  if ("error" in auth) return auth.error;

  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q") || undefined;
  const categoryId = searchParams.get("categoryId")
    ? Number(searchParams.get("categoryId"))
    : undefined;
  const departmentId = searchParams.get("departmentId")
    ? Number(searchParams.get("departmentId"))
    : undefined;
  const departmentScope = getDepartmentScope(auth.user);
  if (
    departmentId &&
    departmentScope !== undefined &&
    !canAccessDepartment(auth.user, departmentId)
  ) {
    return NextResponse.json(
      { error: "Anda tidak memiliki akses ke departemen tersebut." },
      { status: 403 }
    );
  }
  const locationId = searchParams.get("locationId")
    ? Number(searchParams.get("locationId"))
    : undefined;
  const status = (searchParams.get("status") || undefined) as
    | DeviceStatus
    | undefined;
  const needsInspectionPeriod =
    searchParams.get("needsInspectionPeriod") || undefined;

  const devices = await listDevices({
    q,
    categoryId,
    departmentId,
    departmentIds: departmentScope,
    locationId,
    status,
    missingInspectionPeriod:
      needsInspectionPeriod &&
      /^\d{4}-(0[1-9]|1[0-2])$/.test(needsInspectionPeriod)
        ? needsInspectionPeriod
        : undefined,
  });

  return NextResponse.json({ devices });
}

export async function POST(request: NextRequest) {
  const auth = await requireApiUser("device.create");
  if ("error" in auth) return auth.error;

  try {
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
        { error: "Anda tidak dapat menambahkan device di departemen lain." },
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

    const attrCheck = validateCategoryAttributes(
      category.attributes,
      data.attributes
    );
    if (!attrCheck.ok) {
      return NextResponse.json({ error: attrCheck.error }, { status: 400 });
    }

    if (!data.currentLocationName) {
      return NextResponse.json(
        { error: "Lokasi Fisik Saat Ini wajib diisi." },
        { status: 400 }
      );
    }
    const currentLocationName = data.currentLocationName;

    if (category.code === "EYEWASH" && !["Standing", "Portable"].includes(data.deviceType)) {
      return NextResponse.json(
        { error: "Jenis eyewash harus Standing atau Portable." },
        { status: 400 }
      );
    }

    const departmentRes = await query<{ id: number }>(
      `SELECT id FROM departments WHERE id = $1 AND is_active = true`,
      [data.departmentId]
    );
    if (!departmentRes.rows[0]) {
      return NextResponse.json(
        { error: "Departemen tidak ditemukan atau tidak aktif." },
        { status: 400 }
      );
    }

    const createdId = await withTransaction(async (client) => {
      const currentLocation = await findOrCreateOperationalLocation(
        client,
        currentLocationName,
        data.departmentId
      );
      const homeLocation = await findOrCreateOperationalLocation(
        client,
        data.homeLocationName,
        data.departmentId
      );

      const insertRes = await client.query<{ id: number }>(
        `INSERT INTO devices (
           device_code, category_id, department_id, device_type, brand,
           home_location_id, home_location_text, current_location_id,
           current_department_id, status, is_spare_pool, attributes,
           expired_at, notes, created_by
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb, $13, $14, $15)
         RETURNING id`,
        [
          data.deviceCode.toUpperCase(),
          data.categoryId,
          data.departmentId,
          data.deviceType,
          category.code === "EYEWASH" ? null : data.brand || null,
          homeLocation.id,
          data.homeLocationName,
          currentLocation.id,
          currentLocation.department_id,
          data.status,
          category.code === "APAR" && data.isSparePool,
          JSON.stringify(attrCheck.attributes),
          category.code === "APAR" ? data.expiredAt || null : null,
          data.notes || null,
          auth.user.id,
        ]
      );

      const newId = insertRes.rows[0].id;
      await client.query(
        `INSERT INTO device_movements (
           device_id, movement_type, from_location_id, to_location_id, reason, moved_by
         )
         VALUES ($1, 'INITIAL_PLACEMENT', NULL, $2, $3, $4)`,
        [
          newId,
          currentLocation.id,
          "Penambahan master device baru",
          auth.user.id,
        ]
      );

      return newId;
    });

    return NextResponse.json({ id: createdId }, { status: 201 });
  } catch (err: unknown) {
    const pgErr = err as { code?: string };
    if (pgErr?.code === "23505") {
      return NextResponse.json(
        { error: "Nomor unik device sudah terdaftar. Gunakan kode lain." },
        { status: 409 }
      );
    }
    console.error("Create device error:", err);
    return NextResponse.json(
      { error: "Gagal menyimpan device" },
      { status: 500 }
    );
  }
}
