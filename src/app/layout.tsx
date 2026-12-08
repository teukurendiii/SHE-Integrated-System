import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SHE Integrated System",
  description: "Sistem Pengelolaan Safety Device, Pergerakan Unit, dan Inspeksi Pabrik",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
