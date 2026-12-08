import { z } from "zod";
import type { CategoryAttributeDefinition } from "@/types";

export const devicePayloadSchema = z.object({
  deviceCode: z
    .string()
    .trim()
    .min(2, "Nomor unik device minimal 2 karakter (contoh: HY-01)")
    .max(50, "Nomor unik device maksimal 50 karakter"),
  categoryId: z.coerce
    .number()
    .int()
    .positive("Kategori device wajib dipilih"),
  departmentId: z.coerce
    .number()
    .int()
    .positive("Departemen wajib dipilih"),
  deviceType: z
    .string()
    .trim()
    .min(2, "Jenis device wajib diisi (contoh: Dry Chemical)")
    .max(100),
  brand: z.string().trim().max(100).optional().nullable(),
  homeLocationName: z
    .string()
    .trim()
    .min(1, "Lokasi penempatan tetap wajib diisi.")
    .max(255, "Nama lokasi maksimal 255 karakter."),
  currentLocationName: z
    .string()
    .trim()
    .max(150, "Nama lokasi fisik maksimal 150 karakter.")
    .optional()
    .nullable(),
  status: z.enum(["ACTIVE", "SPARE", "MAINTENANCE", "EXPIRED", "SCRAPPED"]),
  isSparePool: z.boolean().default(false),
  expiredAt: z.string().trim().optional().nullable(),
  notes: z.string().trim().max(1000).optional().nullable(),
  attributes: z.record(z.any()).default({}),
});

export function validateCategoryAttributes(
  definitions: CategoryAttributeDefinition[],
  rawAttributes: Record<string, unknown>
): {
  ok: true;
  attributes: Record<string, string | number | boolean | null>;
} | {
  ok: false;
  error: string;
} {
  const normalized: Record<string, string | number | boolean | null> = {};

  for (const def of definitions) {
    const rawVal = rawAttributes[def.attrKey];
    const isEmpty =
      rawVal === undefined ||
      rawVal === null ||
      (typeof rawVal === "string" && rawVal.trim() === "");

    if (isEmpty) {
      if (def.isRequired) {
        return {
          ok: false,
          error: `Atribut "${def.attrLabel}" wajib diisi untuk kategori ini.`,
        };
      }
      continue;
    }

    if (def.inputType === "NUMBER") {
      const num = Number(rawVal);
      if (!Number.isFinite(num) || num <= 0) {
        return {
          ok: false,
          error: `Atribut "${def.attrLabel}" harus berupa angka lebih dari 0.`,
        };
      }
      normalized[def.attrKey] = num;
    } else if (def.inputType === "SELECT") {
      const str = String(rawVal).trim();
      if (def.selectOptions && !def.selectOptions.includes(str)) {
        return {
          ok: false,
          error: `Nilai "${def.attrLabel}" tidak valid. Pilih salah satu: ${def.selectOptions.join(", ")}.`,
        };
      }
      normalized[def.attrKey] = str;
    } else if (def.inputType === "BOOLEAN") {
      normalized[def.attrKey] = rawVal === true || rawVal === "true";
    } else {
      normalized[def.attrKey] = String(rawVal).trim();
    }
  }

  // Simpan juga field tambahan fleksibel jika ada pada payload
  for (const [k, v] of Object.entries(rawAttributes)) {
    if (k in normalized) continue;
    if (v === undefined || v === null || v === "") continue;
    if (
      typeof v === "string" ||
      typeof v === "number" ||
      typeof v === "boolean"
    ) {
      normalized[k] = v;
    }
  }

  return { ok: true, attributes: normalized };
}
