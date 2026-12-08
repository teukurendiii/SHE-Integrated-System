import { randomInt } from "node:crypto";
import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { query } from "@/lib/db";
import { createSmtpTransport } from "@/lib/email";

const requestSchema = z.object({
  identifier: z.string().trim().min(1).max(150),
});

const GENERIC_RESPONSE = {
  message:
    "Jika akun aktif dengan email terdaftar ditemukan, kode OTP akan dikirim dalam beberapa menit.",
};

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Permintaan pemulihan tidak valid." },
      { status: 400 }
    );
  }

  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Username atau email wajib diisi." },
      { status: 400 }
    );
  }

  let mailer: ReturnType<typeof createSmtpTransport>;
  try {
    mailer = createSmtpTransport();
  } catch (error) {
    console.error("Password reset SMTP configuration error:", error);
    return NextResponse.json(
      {
        error:
          "Email pemulihan belum dikonfigurasi. Hubungi administrator untuk mengatur SMTP.",
      },
      { status: 503 }
    );
  }

  try {
    const userResult = await query<{ id: number; email: string | null }>(
      `SELECT id, email
       FROM users
       WHERE is_active = true
         AND (username = $1 OR LOWER(email) = LOWER($1))
       LIMIT 1`,
      [parsed.data.identifier]
    );
    const user = userResult.rows[0];
    if (!user?.email) {
      return NextResponse.json(GENERIC_RESPONSE);
    }

    const otp = String(randomInt(100000, 1000000));
    const otpHash = await bcrypt.hash(otp, 10);
    const inserted = await query<{ user_id: number }>(
      `INSERT INTO password_reset_otps (
         user_id, otp_hash, expires_at, attempt_count, max_attempts, created_at
       )
       VALUES ($1, $2, NOW() + INTERVAL '10 minutes', 0, 5, NOW())
       ON CONFLICT (user_id) DO UPDATE
         SET otp_hash = EXCLUDED.otp_hash,
             expires_at = EXCLUDED.expires_at,
             attempt_count = 0,
             max_attempts = EXCLUDED.max_attempts,
             created_at = NOW()
         WHERE password_reset_otps.created_at < NOW() - INTERVAL '1 minute'
       RETURNING user_id`,
      [user.id, otpHash]
    );

    if (inserted.rowCount === 0) {
      return NextResponse.json(GENERIC_RESPONSE);
    }

    try {
      await mailer.transporter.sendMail({
        from: mailer.from,
        to: user.email,
        subject: "Kode OTP pemulihan akun SHE",
        text: `Kode OTP untuk mengatur ulang password Anda adalah ${otp}. Kode berlaku selama 10 menit dan maksimal 5 kali percobaan.`,
      });
    } catch (error) {
      console.error("Password reset email delivery error:", error);
      await query(
        `DELETE FROM password_reset_otps
         WHERE user_id = $1 AND otp_hash = $2`,
        [user.id, otpHash]
      );
      return NextResponse.json(
        {
          error:
            "Email OTP gagal dikirim. Periksa konfigurasi SMTP atau hubungi administrator.",
        },
        { status: 503 }
      );
    }

    return NextResponse.json(GENERIC_RESPONSE);
  } catch (error) {
    console.error("Password reset request error:", error);
    return NextResponse.json(
      { error: "Layanan pemulihan password tidak tersedia. Coba lagi nanti." },
      { status: 503 }
    );
  }
}
