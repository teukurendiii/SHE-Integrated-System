import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth";
import { withTransaction } from "@/lib/db";
import { getDepartmentScope } from "@/lib/department-scope";

const verifySchema = z.object({
  decision: z.enum(["APPROVED", "REJECTED"]),
  sheNotes: z.string().trim().max(1500).optional().nullable(),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser("inspection.verify_she");
  if ("error" in auth) return auth.error;

  const { id } = await context.params;
  const inspectionId = Number(id);
  if (!Number.isInteger(inspectionId) || inspectionId <= 0) {
    return NextResponse.json(
      { error: "ID pengecekan tidak valid" },
      { status: 400 }
    );
  }

  try {
    const body = await request.json();
    const parsed = verifySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Payload verifikasi tidak valid" },
        { status: 400 }
      );
    }

    const { decision, sheNotes } = parsed.data;
    if (decision === "REJECTED" && (!sheNotes || sheNotes.trim().length < 3)) {
      return NextResponse.json(
        {
          error:
            "Catatan alasan wajib diisi (minimal 3 karakter) saat menolak / meminta cek ulang.",
        },
        { status: 400 }
      );
    }

    const result = await withTransaction(async (client) => {
      const insRes = await client.query<{
        id: number;
        device_id: number;
        department_id_snapshot: number;
        inspector_id: number;
        requires_double_check: boolean;
        status: string;
      }>(
        `SELECT id, device_id, department_id_snapshot, inspector_id, requires_double_check, status
         FROM inspections
         WHERE id = $1
         FOR UPDATE`,
        [inspectionId]
      );

      const ins = insRes.rows[0];
      if (!ins) {
        return { error: "Data pengecekan tidak ditemukan.", httpStatus: 404 };
      }

      const departmentScope = getDepartmentScope(auth.user);
      if (
        departmentScope !== undefined &&
        !departmentScope.includes(ins.department_id_snapshot)
      ) {
        return {
          error: "Anda tidak memiliki akses untuk memverifikasi departemen ini.",
          httpStatus: 403,
        };
      }

      if (!ins.requires_double_check) {
        return {
          error: "Kategori unit ini menggunakan alur standar (tidak memerlukan double check).",
          httpStatus: 400,
        };
      }

      if (ins.status !== "PENDING_SHE_VERIFICATION") {
        return {
          error: "Pengecekan ini sudah diproses sebelumnya.",
          httpStatus: 400,
        };
      }

      if (ins.inspector_id === auth.user.id && !auth.user.isSuperUser) {
        return {
          error:
            "Double check harus dikonfirmasi oleh PIC Tim SHE yang berbeda dari petugas pengecekan awal.",
          httpStatus: 400,
        };
      }

      const nextStatus = decision === "APPROVED" ? "VERIFIED" : "REJECTED";

      await client.query(
        `UPDATE inspections
         SET
           status = $1,
           she_verifier_id = $2,
           she_verified_at = NOW(),
           she_decision = $3,
           she_notes = $4,
           updated_at = NOW()
         WHERE id = $5`,
        [nextStatus, auth.user.id, decision, sheNotes || null, ins.id]
      );

      if (decision === "APPROVED") {
        await client.query(
          `UPDATE devices
           SET last_inspected_at = NOW(), updated_at = NOW()
           WHERE id = $1`,
          [ins.device_id]
        );
      }

      return { status: nextStatus };
    });

    if ("error" in result) {
      return NextResponse.json(
        { error: result.error },
        { status: result.httpStatus }
      );
    }

    return NextResponse.json(result);
  } catch (err) {
    console.error("Verify inspection error:", err);
    return NextResponse.json(
      { error: "Gagal memproses verifikasi SHE" },
      { status: 500 }
    );
  }
}
