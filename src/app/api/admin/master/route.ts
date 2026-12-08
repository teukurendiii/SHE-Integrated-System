import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth";
import { query } from "@/lib/db";

const createCategorySchema = z.object({
  type: z.literal("CATEGORY"),
  code: z
    .string()
    .trim()
    .min(2)
    .max(30)
    .regex(/^[A-Z0-9_]+$/),
  name: z.string().trim().min(2).max(100),
  requiresDoubleCheck: z.boolean().default(false),
});

const createAttrSchema = z.object({
  type: z.literal("CATEGORY_ATTRIBUTE"),
  categoryId: z.coerce.number().int().positive(),
  attrKey: z
    .string()
    .trim()
    .min(2)
    .max(50)
    .regex(/^[a-z0-9_]+$/, "Key atribut gunakan huruf kecil dan underscore"),
  attrLabel: z.string().trim().min(2).max(100),
  inputType: z.enum(["TEXT", "NUMBER", "SELECT", "BOOLEAN", "DATE"]),
  unit: z.string().trim().max(20).optional().nullable(),
  selectOptionsRaw: z.string().trim().optional().nullable(),
  isRequired: z.boolean().default(false),
});

const createLocationSchema = z.object({
  type: z.literal("LOCATION"),
  departmentId: z.coerce.number().int().positive(),
  code: z.string().trim().min(2).max(30),
  name: z.string().trim().min(2).max(150),
  locationType: z.enum(["OPERATIONAL", "STORAGE", "VENDOR"]),
});

const createDeptSchema = z.object({
  type: z.literal("DEPARTMENT"),
  code: z.string().trim().min(2).max(20),
  name: z.string().trim().min(2).max(100),
});

const createChecklistSchema = z.object({
  type: z.literal("CHECKLIST_ITEM"),
  categoryId: z.coerce.number().int().positive(),
  itemCode: z
    .string()
    .trim()
    .min(2)
    .max(50)
    .regex(/^[A-Z0-9_]+$/, "Kode item gunakan huruf kapital dan underscore"),
  itemLabel: z.string().trim().min(2).max(150),
  description: z.string().trim().max(300).optional().nullable(),
});

const masterPayloadSchema = z.discriminatedUnion("type", [
  createCategorySchema,
  createAttrSchema,
  createLocationSchema,
  createDeptSchema,
  createChecklistSchema,
]);

export async function POST(request: NextRequest) {
  const auth = await requireApiUser("admin.master_data");
  if ("error" in auth) return auth.error;

  try {
    const body = await request.json();
    const parsed = masterPayloadSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Data master tidak valid" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    if (data.type === "CATEGORY") {
      await query(
        `INSERT INTO device_categories (code, name, requires_double_check)
         VALUES ($1, $2, $3)`,
        [data.code, data.name, data.requiresDoubleCheck]
      );
    } else if (data.type === "CATEGORY_ATTRIBUTE") {
      const options =
        data.inputType === "SELECT" && data.selectOptionsRaw
          ? data.selectOptionsRaw
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean)
          : null;

      await query(
        `INSERT INTO category_attribute_definitions
           (category_id, attr_key, attr_label, input_type, unit, select_options, is_required)
         VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7)`,
        [
          data.categoryId,
          data.attrKey,
          data.attrLabel,
          data.inputType,
          data.unit || null,
          options ? JSON.stringify(options) : null,
          data.isRequired,
        ]
      );
    } else if (data.type === "LOCATION") {
      await query(
        `INSERT INTO locations (department_id, code, name, location_type)
         VALUES ($1, $2, $3, $4)`,
        [data.departmentId, data.code.toUpperCase(), data.name, data.locationType]
      );
    } else if (data.type === "CHECKLIST_ITEM") {
      await query(
        `INSERT INTO inspection_checklist_templates
           (category_id, item_code, item_label, description)
         VALUES ($1, $2, $3, $4)`,
        [
          data.categoryId,
          data.itemCode.toUpperCase(),
          data.itemLabel,
          data.description || null,
        ]
      );
    } else {
      await query(
        `INSERT INTO departments (code, name)
         VALUES ($1, $2)`,
        [data.code.toUpperCase(), data.name]
      );
    }

    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (err: unknown) {
    const pgErr = err as { code?: string };
    if (pgErr?.code === "23505") {
      return NextResponse.json(
        { error: "Kode atau key sudah terdaftar." },
        { status: 409 }
      );
    }
    console.error("Admin master POST error:", err);
    return NextResponse.json(
      { error: "Gagal menyimpan data master" },
      { status: 500 }
    );
  }
}

const toggleDoubleCheckSchema = z.object({
  categoryId: z.coerce.number().int().positive(),
  requiresDoubleCheck: z.boolean(),
});

export async function PATCH(request: NextRequest) {
  const auth = await requireApiUser("admin.master_data");
  if ("error" in auth) return auth.error;

  try {
    const body = await request.json();
    const parsed = toggleDoubleCheckSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Payload ubah aturan double check tidak valid" },
        { status: 400 }
      );
    }

    await query(
      `UPDATE device_categories
       SET requires_double_check = $1
       WHERE id = $2`,
      [parsed.data.requiresDoubleCheck, parsed.data.categoryId]
    );

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Admin master PATCH error:", err);
    return NextResponse.json(
      { error: "Gagal memperbarui aturan kategori" },
      { status: 500 }
    );
  }
}
