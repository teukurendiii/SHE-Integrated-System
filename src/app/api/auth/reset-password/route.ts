import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { query, withTransaction } from "@/lib/db";
import { passwordSchema } from "@/lib/validation/password";

const resetSchema = z.object({
  identifier: z.string().trim().min(1).max(150),
  otp: z.string().regex(/^\d{6}$/, "Kode OTP harus terdiri dari 6 angka."),
  password: passwordSchema,
});

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Permintaan reset password tidak valid." },
      { status: 400 }
    );
  }

  const parsed = resetSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Data reset password tidak valid." },
      { status: 400 }
    );
  }

  try {
    const userResult = await query<{ id: number }>(
      `SELECT id
       FROM users
       WHERE is_active = true
         AND (username = $1 OR LOWER(email) = LOWER($1))
       LIMIT 1`,
      [parsed.data.identifier]
    );
    const user = userResult.rows[0];
    if (!user) {
      return NextResponse.json(
        { error: "Kode OTP tidak valid atau kedaluwarsa. Minta kode baru." },
        { status: 400 }
      );
    }

    const reset = await withTransaction(async (client) => {
      const otpResult = await client.query<{
        otp_hash: string;
        is_unexpired: boolean;
        attempt_count: number;
        max_attempts: number;
      }>(
        `SELECT
           otp_hash,
           expires_at > NOW() AS is_unexpired,
           attempt_count,
           max_attempts
         FROM password_reset_otps
         WHERE user_id = $1
         FOR UPDATE`,
        [user.id]
      );
      const otpRecord = otpResult.rows[0];
      if (
        !otpRecord ||
        !otpRecord.is_unexpired ||
        otpRecord.attempt_count >= otpRecord.max_attempts
      ) {
        return false;
      }

      const valid = await bcrypt.compare(parsed.data.otp, otpRecord.otp_hash);
      if (!valid) {
        await client.query(
          `UPDATE password_reset_otps
           SET attempt_count = attempt_count + 1
           WHERE user_id = $1`,
          [user.id]
        );
        return false;
      }

      const newPasswordHash = await bcrypt.hash(parsed.data.password, 10);
      await client.query(
        `UPDATE users
         SET password_hash = $1, updated_at = NOW()
         WHERE id = $2`,
        [newPasswordHash, user.id]
      );
      await client.query(
        "DELETE FROM password_reset_otps WHERE user_id = $1",
        [user.id]
      );
      return true;
    });

    if (!reset) {
      return NextResponse.json(
        { error: "Kode OTP tidak valid atau kedaluwarsa. Minta kode baru." },
        { status: 400 }
      );
    }

    return NextResponse.json({ message: "Password berhasil diperbarui." });
  } catch (error) {
    console.error("Password reset error:", error);
    return NextResponse.json(
      { error: "Layanan pemulihan password tidak tersedia. Coba lagi nanti." },
      { status: 503 }
    );
  }
}
