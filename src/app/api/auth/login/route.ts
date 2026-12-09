import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { getMaskedDatabaseHost, query } from "@/lib/db";
import { setSessionCookie } from "@/lib/auth";

const loginSchema = z.object({
  username: z.string().trim().min(1, "Username wajib diisi"),
  password: z.string().min(1, "Password wajib diisi"),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Input login tidak valid" },
        { status: 400 }
      );
    }

    const { username, password } = parsed.data;
    const userRes = await query<{
      id: number;
      username: string;
      password_hash: string;
      is_active: boolean;
    }>(
      `SELECT id, username, password_hash, is_active
       FROM users
       WHERE username = $1`,
      [username]
    );

    const user = userRes.rows[0];
    if (!user || !user.is_active) {
      return NextResponse.json(
        { error: "Username atau password salah" },
        { status: 401 }
      );
    }

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      return NextResponse.json(
        { error: "Username atau password salah" },
        { status: 401 }
      );
    }

    await setSessionCookie(user.id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const code =
      typeof err === "object" && err !== null && "code" in err
        && typeof err.code === "string"
        ? err.code
        : "UNKNOWN";
    const reason =
      typeof err === "object" &&
      err !== null &&
      "message" in err &&
      typeof err.message === "string"
        ? err.message
        : "Unknown login service error";
    console.error("Login error:", err);
    const diagnostic = `code=${code}, message=${reason}, host=${getMaskedDatabaseHost()}`;
    const withDiagnostic = (message: string) =>
      `${message} (${diagnostic})`;

    if (code === "28P01") {
      return NextResponse.json(
        {
          error: withDiagnostic(
            "Kredensial PostgreSQL ditolak. Periksa username dan password pada DATABASE_URL di environment aplikasi."
          ),
        },
        { status: 503 }
      );
    }

    if (code === "3D000") {
      return NextResponse.json(
        {
          error: withDiagnostic(
            "Database SHE tidak ditemukan. Periksa DATABASE_URL dan pastikan database sudah dibuat."
          ),
        },
        { status: 503 }
      );
    }

    if (
      code === "42P01" ||
      code === "42703" ||
      code === "3F000"
    ) {
      return NextResponse.json(
        {
          error: withDiagnostic(
            "Skema database belum lengkap. Jalankan npm run db:setup menggunakan DATABASE_URL yang benar."
          ),
        },
        { status: 503 }
      );
    }

    if (
      code === "ECONNREFUSED" ||
      code === "ETIMEDOUT" ||
      code === "ENOTFOUND" ||
      code.startsWith("08")
    ) {
      return NextResponse.json(
        {
          error: withDiagnostic(
            "PostgreSQL tidak dapat dijangkau. Pastikan DATABASE_URL benar dan database dapat diakses dari aplikasi."
          ),
        },
        { status: 503 }
      );
    }

    return NextResponse.json(
      {
        error: withDiagnostic(
          "Terjadi kesalahan pada layanan login. Hubungi administrator."
        ),
      },
      { status: 500 }
    );
  }
}
