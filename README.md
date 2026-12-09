# SHE Integrated System

Aplikasi web terintegrasi untuk manajemen inventaris perangkat keselamatan kerja (Safety, Health & Environment), pelacakan perpindahan unit, serta pencatatan inspeksi berkala di lingkungan pabrik.

## Fitur Utama

- **Master Safety Device**: Pengelolaan data perangkat keselamatan mencakup APAR, Hydrant, Eyewash, dan Tandu lengkap dengan spesifikasi kategori, departemen, status unit (`ACTIVE`, `SPARE`, `MAINTENANCE`, `EXPIRED`, `SCRAPPED`), serta lokasi penempatan.
- **Pergerakan & Pergantian Unit**: Pencatatan riwayat perpindahan lokasi fisik perangkat dan pengelolaan unit cadangan (spare pool) agar ketertelusuran aset tetap terjaga.
- **Inspeksi Berkala (Double-Check Workflow)**: Formulir pengecekan spesifik per kategori perangkat yang diselaraskan dengan standar PJK3, ISO 45001, ISO 14001, ISO 9001, dan Process Safety Management (PSM), dilengkapi alur verifikasi berjenjang antara PIC Departemen dan PIC Tim SHE.
- **Laporan Monitoring**: Ringkasan kondisi perangkat, jadwal kedaluwarsa/refill, serta status penyelesaian inspeksi.
- **Role-Based Access & SuperUser Control**: Pengaturan hak akses pengguna (`superuser`, `she.pic`, `prd.pic`, `viewer`) serta kontrol visibilitas fitur.

## Tech Stack

- **Framework**: Next.js (App Router)
- **Database**: PostgreSQL (SQL murni pada direktori `db/migrations`)
- **Styling**: Tailwind CSS

## Setup Lokal

1. **Clone repository dan install dependensi**
   ```bash
   git clone [https://github.com/USERNAME_LU/NAMA_REPO.git](https://github.com/USERNAME_LU/NAMA_REPO.git)
   cd NAMA_REPO
   npm install
   ```

2. **Jalankan migrasi PostgreSQL**
   Set `DATABASE_URL` ke database PostgreSQL lokal atau Neon, lalu jalankan:
   ```bash
   npm run db:migrate
   ```
   Untuk migrasi sekaligus mengisi data awal dan data contoh:
   ```bash
   npm run db:setup
   ```
   Kedua perintah membaca `DATABASE_URL`; koneksi lokal menggunakan non-SSL dan koneksi cloud menggunakan SSL.

3. **Siapkan Neon melalui SQL Editor**
   Salin seluruh isi [`db/neon_all_in_one.sql`](./db/neon_all_in_one.sql) ke Neon SQL Editor dan jalankan sebagai satu skrip. File tersebut berisi skema idempoten serta data master dan akun awal `superuser`.
