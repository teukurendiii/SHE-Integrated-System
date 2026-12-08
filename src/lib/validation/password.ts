import { z } from "zod";

export const passwordSchema = z
  .string()
  .min(8, "Password harus memiliki minimal 8 karakter.")
  .refine((value) => /[A-Z]/.test(value), "Password harus memiliki huruf besar.")
  .refine((value) => /[a-z]/.test(value), "Password harus memiliki huruf kecil.")
  .refine((value) => /\d/.test(value), "Password harus memiliki angka.")
  .refine(
    (value) => new TextEncoder().encode(value).length <= 72,
    "Password maksimal 72 byte."
  );
