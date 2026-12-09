import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth";
import { query, withTransaction } from "@/lib/db";
import { getDepartmentScope } from "@/lib/department-scope";
import {
  listActiveTempReplacements,
  listMovements,
} from "@/lib/queries/movements";

const replaceSchema = z.object({
  actionType: z.literal("REPLACE"),
  oldDeviceId: z.coerce.number().int().positive("Unit lama wajib dipilih"),
  targetLocationId: z.coerce
    .number()
    .int()
    .positive("Lokasi tujuan unit lama wajib dipilih"),
  oldDeviceNewStatus: z.enum(["EXPIRED", "MAINTENANCE", "SCRAPPED"]),
  replacementDeviceId: z.coerce.number().int().positive().optional().nullable(),
  replacementNature: z.enum(["TEMPORARY", "PERMANENT"]).default("TEMPORARY"),
  movedAt: z.string().trim().optional().nullable(),
  reason: z.string().trim().min(3, "Alasan pergerakan/pergantian wajib diisi"),
});

const restoreSchema = z.object({
  actionType: z.literal("RESTORE"),
  originalDeviceId: z.coerce
    .number()
    .int()
    .positive("Unit asli wajib dipilih"),
  newExpiredAt: z.string().trim().optional().nullable(),
  movedAt: z.string().trim().optional().nullable(),
  reason: z.string().trim().min(3, "Catatan pengembalian wajib diisi"),
});

const relocateSchema = z.object({
  actionType: z.literal("RELOCATE"),
  deviceId: z.coerce.number().int().positive("Unit wajib dipilih"),
  targetLocationId: z.coerce
    .number()
    .int()
    .positive("Lokasi tujuan wajib dipilih"),
  updateHomeLocation: z.boolean().default(true),
  newStatus: z
    .enum(["ACTIVE", "SPARE", "MAINTENANCE", "EXPIRED", "SCRAPPED"])
    .optional(),
  movedAt: z.string().trim().optional().nullable(),
  reason: z.string().trim().min(3, "Alasan perpindahan wajib diisi"),
});

const movementRequestSchema = z.discriminatedUnion("actionType", [
  replaceSchema,
  restoreSchema,
  relocateSchema,
]);

class DepartmentScopeError extends Error {}

export async function GET(request: NextRequest) {
  const auth = await requireApiUser("movement.view");
  if ("error" in auth) return auth.error;

  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q") || undefined;
  const deviceId = searchParams.get("deviceId")
    ? Number(searchParams.get("deviceId"))
    : undefined;
  const movementType = searchParams.get("movementType") || undefined;
  const departmentIds = getDepartmentScope(auth.user);
  if (deviceId && departmentIds !== undefined) {
    const device = await query<{ current_department_id: number }>(
      "SELECT current_department_id FROM devices WHERE id = $1",
      [deviceId]
    );
    if (
      !device.rows[0] ||
      !departmentIds.includes(device.rows[0].current_department_id)
    ) {
      return NextResponse.json(
        { error: "Anda tidak memiliki akses ke departemen device ini." },
        { status: 403 }
      );
    }
  }

  const [movements, activeReplacements] = await Promise.all([
    listMovements({ q, deviceId, movementType, departmentIds }),
    listActiveTempReplacements(departmentIds),
  ]);

  return NextResponse.json({ movements, activeReplacements });
}

export async function POST(request: NextRequest) {
  const auth = await requireApiUser("movement.create");
  if ("error" in auth) return auth.error;
  const departmentIds = getDepartmentScope(auth.user);
  const assertDepartmentScope = (departmentId: number) => {
    if (
      departmentIds !== undefined &&
      !departmentIds.includes(departmentId)
    ) {
      throw new DepartmentScopeError(
        "Anda tidak dapat mengakses departemen di luar penugasan Anda."
      );
    }
  };

  try {
    const body = await request.json();
    const parsed = movementRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message || "Payload pergerakan tidak valid",
        },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const movedAtValue = data.movedAt ? new Date(data.movedAt) : new Date();
    if (Number.isNaN(movedAtValue.getTime())) {
      return NextResponse.json(
        { error: "Format tanggal pergerakan tidak valid" },
        { status: 400 }
      );
    }

    await withTransaction(async (client) => {
      if (data.actionType === "REPLACE") {
        if (
          data.replacementDeviceId &&
          data.replacementDeviceId === data.oldDeviceId
        ) {
          throw new Error("Unit pengganti tidak boleh sama dengan unit lama.");
        }

        const oldRes = await client.query<{
          id: number;
          device_code: string;
          current_location_id: number;
          current_department_id: number;
          replacing_device_id: number | null;
        }>(
          `SELECT id, device_code, current_location_id, current_department_id, replacing_device_id
           FROM devices WHERE id = $1 FOR UPDATE`,
          [data.oldDeviceId]
        );
        const oldDev = oldRes.rows[0];
        if (!oldDev) throw new Error("Unit lama tidak ditemukan.");
        assertDepartmentScope(oldDev.current_department_id);

        const existingReplacement = await client.query<{ device_code: string }>(
          "SELECT device_code FROM devices WHERE replacing_device_id = $1",
          [oldDev.id]
        );
        if (existingReplacement.rows[0]) {
          throw new Error(
            `Unit ${oldDev.device_code} sudah digantikan sementara oleh ${existingReplacement.rows[0].device_code}.`
          );
        }

        const targetLocRes = await client.query<{
          id: number;
          department_id: number;
        }>("SELECT id, department_id FROM locations WHERE id = $1", [
          data.targetLocationId,
        ]);
        const targetLoc = targetLocRes.rows[0];
        if (!targetLoc) throw new Error("Lokasi tujuan unit lama tidak valid.");
        assertDepartmentScope(targetLoc.department_id);

        const groupId = crypto.randomUUID();
        const oldMoveType =
          data.oldDeviceNewStatus === "SCRAPPED"
            ? "SCRAP"
            : "PULL_FOR_MAINTENANCE";

        await client.query(
          `UPDATE devices
           SET
             current_location_id = $1,
             current_department_id = $2,
             status = $3,
             replacing_device_id = NULL,
             updated_at = NOW()
           WHERE id = $4`,
          [targetLoc.id, targetLoc.department_id, data.oldDeviceNewStatus, oldDev.id]
        );

        await client.query(
          `INSERT INTO device_movements (
             movement_group_id, device_id, movement_type, replacement_nature,
             from_location_id, to_location_id, related_device_id, reason, moved_by, moved_at
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
          [
            groupId,
            oldDev.id,
            oldMoveType,
            data.replacementDeviceId ? data.replacementNature : null,
            oldDev.current_location_id,
            targetLoc.id,
            data.replacementDeviceId || null,
            data.reason,
            auth.user.id,
            movedAtValue.toISOString(),
          ]
        );

        if (data.replacementDeviceId) {
          const repRes = await client.query<{
            id: number;
            device_code: string;
            current_location_id: number;
            current_department_id: number;
            status: string;
            replacing_device_id: number | null;
          }>(
            `SELECT id, device_code, current_location_id, current_department_id, status, replacing_device_id
             FROM devices WHERE id = $1 FOR UPDATE`,
            [data.replacementDeviceId]
          );
          const repDev = repRes.rows[0];
          if (!repDev) throw new Error("Unit pengganti tidak ditemukan.");
          assertDepartmentScope(repDev.current_department_id);
          if (repDev.replacing_device_id !== null) {
            throw new Error(
              `Unit ${repDev.device_code} sedang aktif menggantikan unit lain.`
            );
          }

          if (data.replacementNature === "TEMPORARY") {
            await client.query(
              `UPDATE devices
               SET
                 current_location_id = $1,
                 current_department_id = $2,
                 status = 'ACTIVE',
                 replacing_device_id = $3,
                 updated_at = NOW()
               WHERE id = $4`,
              [
                oldDev.current_location_id,
                oldDev.current_department_id,
                oldDev.id,
                repDev.id,
              ]
            );
          } else {
            await client.query(
              `UPDATE devices
               SET
                 home_location_id = $1,
                home_location_text = (
                  SELECT name FROM locations WHERE id = $1
                ),
                 current_location_id = $1,
                 current_department_id = $2,
                 status = 'ACTIVE',
                 is_spare_pool = false,
                 replacing_device_id = NULL,
                 updated_at = NOW()
               WHERE id = $3`,
              [
                oldDev.current_location_id,
                oldDev.current_department_id,
                repDev.id,
              ]
            );
          }

          await client.query(
            `INSERT INTO device_movements (
               movement_group_id, device_id, movement_type, replacement_nature,
               from_location_id, to_location_id, related_device_id, reason, moved_by, moved_at
             )
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
            [
              groupId,
              repDev.id,
              data.replacementNature === "TEMPORARY"
                ? "TEMP_REPLACEMENT_IN"
                : "PERMANENT_REPLACEMENT_IN",
              data.replacementNature,
              repDev.current_location_id,
              oldDev.current_location_id,
              oldDev.id,
              data.reason,
              auth.user.id,
              movedAtValue.toISOString(),
            ]
          );
        }
      } else if (data.actionType === "RESTORE") {
        const origRes = await client.query<{
          id: number;
          device_code: string;
          current_department_id: number;
          home_location_id: number | null;
          current_location_id: number;
        }>(
          `SELECT id, device_code, current_department_id, home_location_id, current_location_id
           FROM devices WHERE id = $1 FOR UPDATE`,
          [data.originalDeviceId]
        );
        const origDev = origRes.rows[0];
        if (!origDev) throw new Error("Unit asli tidak ditemukan.");
        assertDepartmentScope(origDev.current_department_id);

        const spareRes = await client.query<{
          id: number;
          device_code: string;
          current_department_id: number;
          home_location_id: number | null;
          current_location_id: number;
        }>(
          `SELECT id, device_code, current_department_id, home_location_id, current_location_id
           FROM devices WHERE replacing_device_id = $1 FOR UPDATE`,
          [origDev.id]
        );
        const spareDev = spareRes.rows[0] || null;
        if (spareDev) assertDepartmentScope(spareDev.current_department_id);

        const restoreLocationId =
          origDev.home_location_id ??
          spareDev?.current_location_id ??
          origDev.current_location_id;

        const restoreLocRes = await client.query<{
          id: number;
          department_id: number;
        }>("SELECT id, department_id FROM locations WHERE id = $1", [
          restoreLocationId,
        ]);
        const restoreLoc = restoreLocRes.rows[0];
        if (!restoreLoc) throw new Error("Lokasi asal unit tidak valid.");
        assertDepartmentScope(restoreLoc.department_id);

        const groupId = crypto.randomUUID();

        await client.query(
          `UPDATE devices
           SET
             current_location_id = $1,
             current_department_id = $2,
             status = 'ACTIVE',
             expired_at = COALESCE($3::date, expired_at),
             updated_at = NOW()
           WHERE id = $4`,
          [
            restoreLoc.id,
            restoreLoc.department_id,
            data.newExpiredAt || null,
            origDev.id,
          ]
        );

        await client.query(
          `INSERT INTO device_movements (
             movement_group_id, device_id, movement_type, replacement_nature,
             from_location_id, to_location_id, related_device_id, reason, moved_by, moved_at
           )
           VALUES ($1, $2, 'RETURN_TO_SERVICE', 'TEMPORARY', $3, $4, $5, $6, $7, $8)`,
          [
            groupId,
            origDev.id,
            origDev.current_location_id,
            restoreLoc.id,
            spareDev?.id || null,
            data.reason,
            auth.user.id,
            movedAtValue.toISOString(),
          ]
        );

        if (spareDev) {
          const spareReturnLocId =
            spareDev.home_location_id ?? origDev.current_location_id;
          const spareLocRes = await client.query<{
            id: number;
            department_id: number;
          }>("SELECT id, department_id FROM locations WHERE id = $1", [
            spareReturnLocId,
          ]);
          const spareLoc = spareLocRes.rows[0];

          if (spareLoc) {
            assertDepartmentScope(spareLoc.department_id);
            await client.query(
              `UPDATE devices
               SET
                 current_location_id = $1,
                 current_department_id = $2,
                 status = 'SPARE',
                 replacing_device_id = NULL,
                 updated_at = NOW()
               WHERE id = $3`,
              [spareLoc.id, spareLoc.department_id, spareDev.id]
            );

            await client.query(
              `INSERT INTO device_movements (
                 movement_group_id, device_id, movement_type, replacement_nature,
                 from_location_id, to_location_id, related_device_id, reason, moved_by, moved_at
               )
               VALUES ($1, $2, 'RETURN_TO_SPARE', 'TEMPORARY', $3, $4, $5, $6, $7, $8)`,
              [
                groupId,
                spareDev.id,
                spareDev.current_location_id,
                spareLoc.id,
                origDev.id,
                data.reason,
                auth.user.id,
                movedAtValue.toISOString(),
              ]
            );
          }
        }
      } else {
        const devRes = await client.query<{
          id: number;
          current_location_id: number;
          current_department_id: number;
          status: string;
        }>(
          `SELECT id, current_location_id, current_department_id, status
           FROM devices WHERE id = $1 FOR UPDATE`,
          [data.deviceId]
        );
        const dev = devRes.rows[0];
        if (!dev) throw new Error("Unit tidak ditemukan.");
        assertDepartmentScope(dev.current_department_id);

        const targetLocRes = await client.query<{
          id: number;
          department_id: number;
        }>("SELECT id, department_id FROM locations WHERE id = $1", [
          data.targetLocationId,
        ]);
        const targetLoc = targetLocRes.rows[0];
        if (!targetLoc) throw new Error("Lokasi tujuan tidak valid.");
        assertDepartmentScope(targetLoc.department_id);

        await client.query(
          `UPDATE devices
           SET
             current_location_id = $1,
             current_department_id = $2,
             home_location_id = CASE WHEN $3 THEN $1 ELSE home_location_id END,
             home_location_text = CASE
               WHEN $3 THEN (SELECT name FROM locations WHERE id = $1)
               ELSE home_location_text
             END,
             status = COALESCE($4, status),
             updated_at = NOW()
           WHERE id = $5`,
          [
            targetLoc.id,
            targetLoc.department_id,
            data.updateHomeLocation,
            data.newStatus || null,
            dev.id,
          ]
        );

        await client.query(
          `INSERT INTO device_movements (
             device_id, movement_type, from_location_id, to_location_id, reason, moved_by, moved_at
           )
           VALUES ($1, 'RELOCATION', $2, $3, $4, $5, $6)`,
          [
            dev.id,
            dev.current_location_id,
            targetLoc.id,
            data.reason,
            auth.user.id,
            movedAtValue.toISOString(),
          ]
        );
      }
    });

    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Gagal mencatat pergerakan unit";
    return NextResponse.json(
      { error: message },
      { status: err instanceof DepartmentScopeError ? 403 : 400 }
    );
  }
}
