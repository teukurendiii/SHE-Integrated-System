"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";

export function ForgotPasswordForm() {
  const [identifier, setIdentifier] = useState("");
  const [otp, setOtp] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [step, setStep] = useState<"request" | "reset">("request");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleRequestOtp(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setMessage(null);
    setLoading(true);

    try {
      const response = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier }),
      });
      const data = await response.json();

      if (!response.ok) {
        setError(data.error || "Tidak dapat mengirim kode OTP.");
        return;
      }

      setStep("reset");
      setMessage(data.message);
    } catch {
      setError("Gagal terhubung ke server.");
    } finally {
      setLoading(false);
    }
  }

  async function handleResetPassword(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setMessage(null);

    if (password !== confirmPassword) {
      setError("Konfirmasi password tidak sama.");
      return;
    }

    setLoading(true);
    try {
      const response = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier, otp, password }),
      });
      const data = await response.json();

      if (!response.ok) {
        setError(data.error || "Tidak dapat mengatur ulang password.");
        return;
      }

      setMessage("Password berhasil diperbarui. Silakan masuk dengan password baru.");
      setStep("request");
      setIdentifier("");
      setOtp("");
      setPassword("");
      setConfirmPassword("");
    } catch {
      setError("Gagal terhubung ke server.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-100 px-4">
      <section className="w-full max-w-md rounded-md border border-slate-300 bg-white p-6">
        <div className="mb-5 border-b border-slate-200 pb-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Pemulihan Akun
          </p>
          <h1 className="mt-1 text-xl font-bold text-slate-900">
            Atur Ulang Password
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Kode verifikasi dikirim ke alamat email yang terdaftar.
          </p>
        </div>

        {message && (
          <div className="mb-4 rounded border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-800">
            {message}
          </div>
        )}
        {error && (
          <div className="mb-4 rounded border border-red-300 bg-red-50 p-3 text-sm text-red-800">
            {error}
          </div>
        )}

        {step === "request" ? (
          <form onSubmit={handleRequestOtp} className="space-y-4">
            <div>
              <label htmlFor="identifier" className="mb-1 block text-sm font-medium text-slate-800">
                Username atau Email
              </label>
              <input
                id="identifier"
                type="text"
                value={identifier}
                onChange={(event) => setIdentifier(event.target.value)}
                required
                autoComplete="username"
                className="w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded border border-blue-800 bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:bg-blue-400"
            >
              {loading ? "Memproses..." : "Kirim Kode OTP"}
            </button>
          </form>
        ) : (
          <form onSubmit={handleResetPassword} className="space-y-4">
            <div>
              <label htmlFor="otp" className="mb-1 block text-sm font-medium text-slate-800">
                Kode OTP
              </label>
              <input
                id="otp"
                type="text"
                value={otp}
                onChange={(event) => setOtp(event.target.value.replace(/\D/g, "").slice(0, 6))}
                required
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
                className="w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              />
            </div>
            <div>
              <label htmlFor="new-password" className="mb-1 block text-sm font-medium text-slate-800">
                Password Baru
              </label>
              <input
                id="new-password"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
                minLength={8}
                maxLength={72}
                pattern="(?=.*[A-Z])(?=.*[a-z])(?=.*[0-9]).{8,72}"
                title="Minimal 8 karakter, termasuk huruf besar, huruf kecil, dan angka."
                autoComplete="new-password"
                className="w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              />
              <p className="mt-1 text-xs text-slate-500">
                Minimal 8 karakter, termasuk huruf besar, huruf kecil, dan angka.
              </p>
            </div>
            <div>
              <label htmlFor="confirm-password" className="mb-1 block text-sm font-medium text-slate-800">
                Konfirmasi Password Baru
              </label>
              <input
                id="confirm-password"
                type="password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                required
                minLength={8}
                maxLength={72}
                pattern="(?=.*[A-Z])(?=.*[a-z])(?=.*[0-9]).{8,72}"
                title="Minimal 8 karakter, termasuk huruf besar, huruf kecil, dan angka."
                autoComplete="new-password"
                className="w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded border border-blue-800 bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:bg-blue-400"
            >
              {loading ? "Memproses..." : "Verifikasi dan Simpan Password"}
            </button>
            <button
              type="button"
              onClick={() => {
                setStep("request");
                setError(null);
                setMessage(null);
              }}
              className="w-full rounded border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Kirim Kode Baru
            </button>
          </form>
        )}

        <div className="mt-5 border-t border-slate-200 pt-4 text-sm">
          <Link href="/login" className="font-medium text-blue-700 hover:underline">
            Kembali ke halaman login
          </Link>
        </div>
      </section>
    </main>
  );
}
