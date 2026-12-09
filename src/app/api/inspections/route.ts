import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth";
import { withTransaction } from "@/lib/db";
import {
  canAccessDepartment,
  getDepartmentScope,
} from "@/lib/department-scope";
import { hasPermission } from "@/lib/permissions";
import { listInspections } from "@/lib/queries/inspections";
import type { InspectionStatus } from "@/types";

const createInspectionSchema = z.object({
  deviceId: z.coerce.number().int().positive("Unit safety device wajib dipilih"),
  inspectionPeriod: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}$/, "Format periode harus YYYY-MM (contoh: 2026-12)"),
  overallCondition: z.enum(["GOOD", "NEEDS_ATTENTION", "CRITICAL"]),
  inspectorNotes: z.string().trim().max(1500).optional().nullable(),
  items: z
    .array(
      z.object({
        templateItemId: z.coerce.number().int().positive(),
        itemLabelSnapshot: z.string().trim().min(1).max(150),
        descriptionSnapshot: z.string().max(1000).optional().nullable(),
        result: z.enum(["OK", "NOT_OK", "NA"]),
        notes: z.string().trim().max(500).optional().nullable(),
      })
    )
    .default([]),
});

export async function GET(request: NextRequest) {
  const auth = await requireApiUser("inspection.view");
  if ("error" in auth) return auth.error;

  const { searchParams } = new URL(request.url);
  const period = searchParams.get("period") || undefined;
  const status = (searchParams.get("status") || undefined) as
    | InspectionStatus
    | undefined;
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
  const deviceId = searchParams.get("deviceId")
    ? Number(searchParams.get("deviceId"))
    : undefined;
  const q = searchParams.get("q") || undefined;

  const inspections = await listInspections({
    period,
    status,
    categoryId,
    departmentId,
    departmentIds: departmentScope,
    deviceId,
    q,
  });

  return NextResponse.json({ inspections });
}

export async function POST(request: NextRequest) {
  const auth = await requireApiUser("inspection.create");
  if ("error" in auth) return auth.error;

  try {
    const body = await request.json();
    const parsed = createInspectionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message || "Data pengecekan tidak valid",
        },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const canVerifyShe = hasPermission(auth.user, "inspection.verify_she");
    const departmentScope = getDepartmentScope(auth.user);

    const result = await withTransaction(async (client) => {
      const devRes = await client.query<{
        id: number;
        device_code: string;
        category_id: number;
        current_location_id: number;
        current_department_id: number;
        status: string;
        requires_double_check: boolean;
      }>(
        `SELECT
           d.id,
           d.device_code,
           d.category_id,
           d.current_location_id,
           d.current_department_id,
           d.status,
           c.requires_double_check
         FROM devices d
         JOIN device_categories c ON c.id = d.category_id
         WHERE d.id = $1`,
        [data.deviceId]
      );

      const dev = devRes.rows[0];
      if (!dev) {
        return { error: "Unit safety device tidak ditemukan.", httpStatus: 404 };
      }

      if (dev.status === "SCRAPPED") {
        return {
          error: `Unit ${dev.device_code} berstatus afkir/nonaktif sehingga tidak dapat dicek.`,
          httpStatus: 400,
        };
      }

      // PIC Departemen hanya boleh mengecek unit yang berada di departemennya
      if (
        departmentScope !== undefined &&
        !departmentScope.includes(dev.current_department_id)
      ) {
        return {
          error:
            "Anda tidak dapat menginput pengecekan untuk departemen di luar penugasan Anda.",
          httpStatus: 403,
        };
      }

      if (
        auth.user.departmentId &&
        !auth.user.isSuperUser &&
        departmentScope === undefined &&
        !canVerifyShe &&
        dev.current_department_id !== auth.user.departmentId
      ) {
        return {
          error:
            "Anda hanya dapat menginput pengecekan untuk unit di departemen Anda.",
          httpStatus: 403,
        };
      }

      const existingRes = await client.query<{ id: number; status: string }>(
        `SELECT id, status
         FROM inspections
         WHERE device_id = $1
           AND inspection_period = $2
           AND status <> 'REJECTED'`,
        [dev.id, data.inspectionPeriod]
      );
      if (existingRes.rows[0]) {
        return {
          error: `Unit ${dev.device_code} sudah memiliki pengecekan aktif pada periode ${data.inspectionPeriod}.`,
          httpStatus: 409,
        };
      }

      const templatesRes = await client.query<{
        id: number;
        item_label: string;
        description: string | null;
      }>(
        `SELECT id, item_label, description
         FROM inspection_checklist_templates
         WHERE category_id = $1 AND is_active = true
         ORDER BY sort_order ASC, id ASC`,
        [dev.category_id]
      );
      const answersByTemplateId = new Map(
        data.items.map((item) => [item.templateItemId, item])
      );
      if (
        answersByTemplateId.size !== data.items.length ||
        templatesRes.rows.length !== data.items.length ||
        templatesRes.rows.some((template) => {
          const answer = answersByTemplateId.get(template.id);
          return (
            !answer ||
            answer.itemLabelSnapshot !== template.item_label ||
            (answer.descriptionSnapshot ?? null) !== template.description
          );
        })
      ) {
        return {
          error: "Checklist telah berubah. Muat ulang form sebelum menyimpan.",
          httpStatus: 409,
        };
      }

      const initialStatus: InspectionStatus = dev.requires_double_check
        ? "PENDING_SHE_VERIFICATION"
        : "COMPLETED";

      const insRes = await client.query<{ id: number }>(
        `INSERT INTO inspections (
           device_id,
           location_id_snapshot,
           department_id_snapshot,
           inspection_period,
           requires_double_check,
           status,
           overall_condition,
           inspector_id,
           inspector_notes
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         RETURNING id`,
        [
          dev.id,
          dev.current_location_id,
          dev.current_department_id,
          data.inspectionPeriod,
          dev.requires_double_check,
          initialStatus,
          data.overallCondition,
          auth.user.id,
          data.inspectorNotes || null,
        ]
      );

      const inspectionId = insRes.rows[0].id;

      for (const template of templatesRes.rows) {
        const answer = answersByTemplateId.get(template.id);
        if (!answer) {
          throw new Error("Checklist answer missing after validation.");
        }
        await client.query(
          `INSERT INTO inspection_items (
             inspection_id, template_item_id, item_label_snapshot,
             description_snapshot, result, notes
           )
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [
            inspectionId,
            template.id,
            template.item_label,
            template.description,
            answer.result,
            answer.notes || null,
          ]
        );
      }

      // Untuk alur standar (tanpa double check), perbarui last_inspected_at langsung
      if (!dev.requires_double_check) {
        await client.query(
          `UPDATE devices
           SET last_inspected_at = NOW(), updated_at = NOW()
           WHERE id = $1`,
          [dev.id]
        );
      }

      return { id: inspectionId, status: initialStatus };
    });

    if ("error" in result) {
      return NextResponse.json(
        { error: result.error },
        { status: result.httpStatus }
      );
    }

    return NextResponse.json(result, { status: 201 });
  } catch (err: unknown) {
    const pgErr = err as { code?: string };
    if (pgErr?.code === "23505") {
      return NextResponse.json(
        { error: "Unit sudah memiliki pengecekan aktif pada periode ini." },
        { status: 409 }
      );
    }
    console.error("Create inspection error:", err);
    return NextResponse.json(
      { error: "Gagal menyimpan hasil pengecekan" },
      { status: 500 }
    );
  }
}
