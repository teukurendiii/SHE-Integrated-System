# SHE Integrated System - Spesifikasi Teknis & Arsitektur (Fase 1)

Dokumen ini menjadi acuan awal pembangunan aplikasi web **SHE Integrated System** untuk kebutuhan operasional keselamatan kerja di pabrik menggunakan **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, dan **PostgreSQL**.

## 1. Tujuan & Ruang Lingkup Fase Awal

Fase awal berfokus pada fungsi inti agar pencatatan perangkat keselamatan, pelacakan perpindahan unit, prosedur inspeksi pabrik, serta pengaturan hak akses berjalan solid dan mudah digunakan di lapangan:

1. **Master Data Safety Device**: Pengelolaan data APAR, Hydrant, Eyewash, Tandu, dan kategori baru di masa depan beserta atribut spesifik per kategori.
2. **Pergerakan & Pergantian Unit**: Pelacakan lokasi fisik aktual setiap unit, termasuk skenario unit expired/rusak yang diganti sementara oleh unit cadangan (`SPARE`).
3. **Prosedur Pengecekan (Inspection) & Double Check**: Alur 2 tahap wajib (PIC Departemen -> Konfirmasi Ulang PIC Tim SHE) untuk kategori `APAR`, `EYEWASH`, dan `TANDU`, serta alur 1 tahap standar yang dapat dikonfigurasi untuk kategori lain.
4. **SuperUser Control Panel**: Pengaturan hak akses granular (menu, tampilan, aksi CRUD, verifikasi, export) per Role maupun override per User.
5. **Dashboard Monitoring & Report Ringkas**: Pemantauan status perangkat, kepatuhan pengecekan bulanan, antrean verifikasi SHE, unit dalam status pergantian sementara, serta export laporan CSV.

## 2. Prinsip Desain Kode & Antarmuka (UI/UX)

Aturan berikut wajib dipatuhi di seluruh implementasi:

- **Sederhana & Langsung (Anti Over-Engineering)**: Tidak membuat abstraksi berlapis (repository pattern, service wrapper berlebihan, DTO mapper, atau factory). Query baca diletakkan terstruktur per domain, mutasi dilakukan melalui Next.js Server Actions dengan validasi `zod`.
- **UI Bersih untuk Lingkungan Kerja Pabrik**:
  - Tidak menggunakan emoticon atau emoji pada teks, label, maupun menu.
  - Tidak menggunakan tanda dash panjang (`--` atau `---`) sebagai hiasan pemisah; gunakan garis border tabel/kartu standar atau tanda hubung tunggal (`-`).
  - Tidak menggunakan tombol melayang (floating island button / pill button melayang). Gunakan tombol, tabel, form, dan sidebar navigasi standar yang kontrasnya tinggi dan mudah dibaca di layar desktop maupun tablet area kerja.
  - Tidak menggunakan gaya dekoratif berlebihan (efek glow, neon, gradasi ramai, blur/glassmorphism, atau animasi gimik).

## 3. Arsitektur Teknis

- **Frontend & Backend**: Next.js (App Router) dengan TypeScript dan Tailwind CSS.
  - Halaman utama menggunakan React Server Components untuk mengambil data langsung dari PostgreSQL.
  - Mutasi data (tambah/ubah device, catat pergerakan, input inspeksi, verifikasi SHE, ubah permission) menggunakan **Next.js Server Actions**.
  - Endpoint API Route Handlers hanya dipakai untuk kebutuhan autentikasi (`/api/auth/login`, `/api/auth/logout`) dan unduh file (`/api/reports/export`).
- **Database & Akses Data**: PostgreSQL diakses langsung menggunakan library `pg` (`node-postgres`) dengan SQL terparameterisasi dan transaksi eksplisit (`BEGIN ... COMMIT`) untuk operasi lintas tabel (seperti swap perangkat dan verifikasi inspeksi).
- **Autentikasi & Sesi**: Login internal pabrik berbasis `username` dan `password` (`bcryptjs` untuk hash password, `jose` untuk signed HTTP-only session cookie).
- **Validasi Input**: `zod` untuk memvalidasi payload form sebelum masuk ke database.

## 4. Role & Matriks Hak Akses (SuperUser Control Panel)

Sistem memisahkan konsep **Role** (hak akses dasar), **Permission** (daftar seluruh fitur/aksi aplikasi), dan **User Permission Override** (pengecualian hak akses untuk user tertentu).

### 4.1 Role Bawaan Sistem

| Kode Role | Nama Role | Deskripsi Tanggung Jawab |
| :--- | :--- | :--- |
| `SUPERUSER` | SuperUser | Memiliki seluruh akses tanpa batas (tidak dapat dicabut). Mengelola user, role, permission matrix, dan master konfigurasi sistem. |
| `SHE_PIC` | PIC Tim SHE | Mengelola master device, mencatat pergerakan/pergantian unit, melakukan verifikasi tahap 2 (double check) atas inspeksi PIC Departemen, melakukan inspeksi langsung, dan melihat laporan. |
| `DEPT_PIC` | PIC Departemen | Melihat daftar device di area/departemen terkait, menginput hasil pengecekan tahap 1 (atau inspeksi standar), dan memantau status verifikasi SHE. |
| `VIEWER` | Management / Viewer | Akses baca saja ke dashboard monitoring dan laporan ringkas tanpa hak mengubah data. |

SuperUser dapat membuat Role tambahan (misalnya `WAREHOUSE_PIC` atau `SAFETY_AUDITOR`) dan mengatur centang permission-nya melalui Control Panel.

### 4.2 Daftar Permission Sistem

Setiap fitur dan aksi dipetakan ke kode permission yang dikelompokkan per modul:

- **Modul Dashboard**: `dashboard.view`
- **Modul Master Device**: `device.view`, `device.create`, `device.update`, `device.delete`
- **Modul Pergerakan & Pergantian**: `movement.view`, `movement.create`
- **Modul Inspeksi**: `inspection.view`, `inspection.create`, `inspection.verify_she`
- **Modul Laporan**: `report.view`, `report.export`
- **Modul Administrasi (Control Panel)**: `admin.users`, `admin.roles_permissions`, `admin.master_data`

### 4.3 Aturan Resolusi Hak Akses Efektif

Untuk setiap pemeriksaan akses pada layout menu (UI) maupun Server Action (backend guard):

1. Jika `role.code === 'SUPERUSER'`, akses selalu **diizinkan**.
2. Jika tidak, cek tabel `user_permission_overrides` untuk pasangan `(user_id, permission_code)`:
   - Jika bernilai `ALLOW`, akses **diizinkan** (menimpa setting role).
   - Jika bernilai `DENY`, akses **ditolak** (menimpa setting role).
3. Jika tidak ada override untuk user tersebut, gunakan nilai `is_allowed` pada tabel `role_permissions`.

## 5. Alur Bisnis Utama

### 5.1 Master Data Safety Device & Atribut Dinamis

1. Setiap unit fisik memiliki nomor unik (`device_code`, contoh: `AP-01`, `HY-01`, `EW-01`, `TD-01`, `AP-CAD-01`).
2. Kategori disimpan di tabel `device_categories` (bukan enum statis di kode), sehingga kategori baru dapat ditambahkan lewat Control Panel tanpa ubah struktur database.
3. Setiap kategori dapat memiliki definisi atribut khusus di tabel `category_attribute_definitions`:
   - `APAR`: `weight_kg` (Tipe: `NUMBER`, Satuan: `kg`, Wajib), dapat ditambah misal `media_expired_months`.
   - `HYDRANT`: `placement_type` wajib, serta tekanan desain dan panjang selang sebagai spesifikasi opsional.
   - `EYEWASH`: jenis `Standing` atau `Portable`, sumber air wajib, dan kapasitas sumber opsional.
   - `TANDU`: tipe tandu wajib dan kapasitas beban aman sebagai spesifikasi opsional.
4. Nilai atribut disimpan pada kolom `devices.attributes` bertipe `JSONB` dan divalidasi berdasarkan definisi kategori saat input/edit.
5. `department_id` mencatat departemen penanggung jawab unit; `current_department_id` tetap mengikuti departemen lokasi fisik dan digunakan oleh alur pergerakan/inspeksi.
6. Setiap perangkat mencatat dua referensi lokasi agar posisi unit tidak membingungkan:
   - `home_location_id`: Lokasi penempatan tetap/standar unit tersebut (untuk unit reguler di area produksi/kantor; untuk unit cadangan di Gudang SHE).
   - `current_location_id`: Lokasi fisik aktual unit **saat ini**.
   - Saat lokasi penempatan tetap atau lokasi fisik baru diketik pada form, sistem memakai lokasi aktif yang cocok atau membuat record lokasi operasional di departemen penanggung jawab. Referensi lokasi tetap terhubung agar alur restore dan riwayat pergerakan tetap valid.

### 5.2 Pergerakan & Pergantian Sementara (Kasus APAR Expired / Maintenance)

Masalah utama di pabrik adalah saat APAR di lapangan expired lalu ditarik dan diganti APAR cadangan (`FREE`), posisi kedua unit sering tidak terlacak. Sistem menyelesaikan hal ini dengan transaksi atomik:

#### Skenario A: Penarikan Unit Expired & Pemasangan Unit Cadangan (Swap)
Misal `AP-01` (terpasang di `Produksi - Line 1`) memasuki masa expired atau rusak, dan diganti sementara oleh `AP-CAD-03` (status `SPARE` di `Gudang SHE`):

1. Operator/PIC SHE membuka menu **Pergerakan & Pergantian**, memilih aksi **Tarik & Ganti Sementara**.
2. Input:
   - Unit yang ditarik: `AP-01`
   - Tujuan unit yang ditarik: `Gudang SHE` atau `Vendor Refill` (tipe lokasi `STORAGE` / `VENDOR`)
   - Status baru unit yang ditarik: `EXPIRED` atau `MAINTENANCE`
   - Unit pengganti (opsional, dipilih dari daftar unit berstatus `SPARE`): `AP-CAD-03`
   - Alasan/catatan pergerakan.
3. Dalam satu transaksi database:
   - `AP-01` diperbarui: `current_location_id` = Gudang SHE/Vendor, `current_department_id` = departemen lokasi tujuan, `status` = `MAINTENANCE` (atau `EXPIRED`).
   - `AP-CAD-03` diperbarui: `current_location_id` = `Produksi - Line 1` (lokasi sebelumnya milik `AP-01`), `current_department_id` = departemen lokasi tersebut, `status` = `ACTIVE`, `replacing_device_id` = `AP-01.id`.
   - Dua baris dicatat pada `device_movements` dengan `movement_group_id` yang sama:
     - Baris 1: `AP-01`, `PULL_FOR_MAINTENANCE`, dari `Line 1` ke `Gudang SHE`, `related_device_id = AP-CAD-03.id`.
     - Baris 2: `AP-CAD-03`, `TEMP_REPLACEMENT_IN`, dari `Gudang SHE` ke `Line 1`, `related_device_id = AP-01.id`.

#### Skenario B: Pengembalian Unit Asli Setelah Refill / Perbaikan (Restore)
Saat `AP-01` selesai diisi ulang dan siap dipasang kembali ke `Produksi - Line 1`:

1. Operator memilih unit `AP-01` (atau `AP-CAD-03` yang sedang menggantikan `AP-01`) dan klik **Kembalikan ke Posisi Awal**.
2. Dalam satu transaksi database:
   - `AP-01` kembali ke `home_location_id` (`Produksi - Line 1`), `status` = `ACTIVE`, `expired_at` diperbarui jika diisi tanggal expired baru.
   - `AP-CAD-03` kembali ke `home_location_id` (`Gudang SHE`), `status` = `SPARE`, `replacing_device_id` = `NULL`.
   - Dua baris dicatat pada `device_movements`: `RETURN_TO_SERVICE` untuk `AP-01` dan `RETURN_TO_SPARE` untuk `AP-CAD-03`.

#### Skenario C: Relokasi Biasa
Unit dipindahkan permanen dari Lokasi A ke Lokasi B (`RELOCATION`): `home_location_id` dan `current_location_id` sama-sama diperbarui ke Lokasi B, dan tercatat di `device_movements`.

### 5.3 Prosedur Pengecekan (Inspection) & Aturan Double Check

Aturan pengecekan ditentukan oleh flag `requires_double_check` pada tabel `device_categories`:
- `APAR`: `requires_double_check = true`
- `EYEWASH`: `requires_double_check = true`
- `TANDU`: `requires_double_check = true`
- `HYDRANT` dan kategori standar lainnya: `requires_double_check = false` (dapat diubah/diperluas oleh SuperUser di master kategori).

#### Alur Status Inspeksi

1. **Kategori dengan Double Check (`APAR`, `EYEWASH`, `TANDU`)**:
   - **Tahap 1 (PIC Departemen)**: Memilih unit di departemennya (atau unit aktif di lokasi kerja), mengisi checklist item (`OK` / `NOT_OK` / `NA`), menentukan kondisi keseluruhan (`GOOD` / `NEEDS_ATTENTION` / `CRITICAL`), dan submit.
   - Status inspeksi tersimpan sebagai `PENDING_SHE_VERIFICATION`. Pada tahap ini, inspeksi **belum** dihitung selesai penuh pada laporan kepatuhan.
   - **Tahap 2 (PIC Tim SHE)**: Membuka tab **Menunggu Verifikasi SHE**, memeriksa fisik ulang di lapangan, lalu memilih salah satu keputusan:
     - **Konfirmasi / Setujui (`APPROVED`)**: Status berubah menjadi `VERIFIED`. `devices.last_inspected_at` diperbarui.
     - **Tolak / Cek Ulang (`REJECTED`)**: Wajib mengisi catatan alasan (`she_notes`). Status menjadi `REJECTED`, dan PIC Departemen dapat melakukan input ulang inspeksi untuk periode yang sama.
   - Validasi Pemisahan Tugas (Segregation of Duties): User yang melakukan verifikasi SHE (`she_verifier_id`) tidak boleh sama dengan user yang menginput Tahap 1 (`inspector_id`), kecuali jika diizinkan khusus oleh kebijakan SuperUser (aturan default: `she_verifier_id <> inspector_id`).

2. **Kategori Standar (`HYDRANT` dan lainnya dengan `requires_double_check = false`)**:
   - PIC yang memiliki izin `inspection.create` mengisi checklist dan submit.
   - Status inspeksi langsung menjadi `COMPLETED`, dan `devices.last_inspected_at` langsung diperbarui.

3. **Aturan Periode Inspeksi**:
   - Setiap inspeksi memiliki `inspection_period` format `YYYY-MM` (contoh: `2026-12`).
   - Satu perangkat hanya boleh memiliki maksimal satu inspeksi aktif (status selain `REJECTED`) per periode bulanan, dijaga dengan partial unique index di PostgreSQL.
   - Setiap record inspeksi menyimpan `location_id_snapshot` dan `department_id_snapshot` agar histori laporan tetap akurat meski unit berpindah lokasi di bulan berikutnya.
   - Label dan kriteria checklist disimpan sebagai snapshot pada item inspeksi agar rincian historis tetap terbaca setelah template diperbarui.

#### Cakupan Checklist Operasional

| Kategori | Kriteria pemeriksaan |
|---|---|
| `APAR` | Akses dan rambu, integritas tabung/bracket, tekanan atau bobot CO2, pin/segel, selang/nozzle, kebocoran, jadwal servis/refill, serta tag dan rekaman inspeksi. |
| `EYEWASH` | Akses/rambu, fixture dan nozzle, penutup debu, aktivasi dan aliran, suplai air/katup, drainase/kebersihan area, serta identitas dan rekaman pemeliharaan. |
| `HYDRANT` | Akses/rambu, tekanan dan rekaman uji, valve, selang, coupling/gasket, nozzle, box/kelengkapan, drainase/limpasan, serta identitas dan rekaman uji. |
| `TANDU` | Penyimpanan/akses, rangka/handle, engsel, pengunci/pin, strap/buckle, matras/canvas, kebersihan/higiene, serta identitas dan rekaman inspeksi. |

Checklist menerapkan intent operasional PJK3/Kemnaker untuk kesiapan peralatan darurat, ISO 45001 untuk kesiapan dan pengendalian bahaya, ISO 14001 untuk drainase/limpasan dan higiene, ISO 9001 untuk ketertelusuran rekaman, serta PSM Mechanical Integrity untuk integritas dan pemeliharaan peralatan. Checklist adalah kontrol internal, bukan pernyataan sertifikasi atau pengganti ketentuan yang berlaku, instruksi pabrikan, maupun pengujian berkala oleh petugas berwenang.

## 6. Skema Database PostgreSQL

Berikut rancangan DDL PostgreSQL yang bersih, ternormalisasi, dan siap dijalankan sebagai migrasi awal (`db/migrations/001_initial_schema.sql`).

```sql
-- 1. Organisasi & Lokasi Pabrik
CREATE TABLE departments (
    id SERIAL PRIMARY KEY,
    code VARCHAR(20) NOT NULL UNIQUE,
    name VARCHAR(100) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE locations (
    id SERIAL PRIMARY KEY,
    department_id INT NOT NULL REFERENCES departments(id) ON DELETE RESTRICT,
    code VARCHAR(30) NOT NULL UNIQUE,
    name VARCHAR(150) NOT NULL,
    location_type VARCHAR(20) NOT NULL
        CHECK (location_type IN ('OPERATIONAL', 'STORAGE', 'VENDOR')),
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. User, Role, dan Permission (SuperUser Control Panel)
CREATE TABLE roles (
    id SERIAL PRIMARY KEY,
    code VARCHAR(50) NOT NULL UNIQUE,
    name VARCHAR(100) NOT NULL,
    description TEXT,
    is_system BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE users (
    id SERIAL PRIMARY KEY,
    username VARCHAR(50) NOT NULL UNIQUE,
    full_name VARCHAR(120) NOT NULL,
    email VARCHAR(150) UNIQUE,
    password_hash TEXT NOT NULL,
    role_id INT NOT NULL REFERENCES roles(id) ON DELETE RESTRICT,
    department_id INT REFERENCES departments(id) ON DELETE SET NULL,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE permissions (
    id SERIAL PRIMARY KEY,
    code VARCHAR(80) NOT NULL UNIQUE,
    module VARCHAR(50) NOT NULL,
    action_type VARCHAR(20) NOT NULL
        CHECK (action_type IN ('MENU', 'VIEW', 'CREATE', 'UPDATE', 'DELETE', 'APPROVE', 'EXPORT')),
    label VARCHAR(120) NOT NULL,
    description TEXT,
    sort_order INT NOT NULL DEFAULT 0
);

CREATE TABLE role_permissions (
    role_id INT NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    permission_id INT NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
    is_allowed BOOLEAN NOT NULL DEFAULT false,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE user_permission_overrides (
    user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    permission_id INT NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
    effect VARCHAR(10) NOT NULL CHECK (effect IN ('ALLOW', 'DENY')),
    updated_by INT REFERENCES users(id) ON DELETE SET NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, permission_id)
);

-- 3. Kategori Safety Device & Atribut Spesifik yang Mudah Diperluas
CREATE TABLE device_categories (
    id SERIAL PRIMARY KEY,
    code VARCHAR(30) NOT NULL UNIQUE,
    name VARCHAR(100) NOT NULL,
    requires_double_check BOOLEAN NOT NULL DEFAULT false,
    inspection_interval_days INT NOT NULL DEFAULT 30,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE category_attribute_definitions (
    id SERIAL PRIMARY KEY,
    category_id INT NOT NULL REFERENCES device_categories(id) ON DELETE CASCADE,
    attr_key VARCHAR(50) NOT NULL,
    attr_label VARCHAR(100) NOT NULL,
    input_type VARCHAR(20) NOT NULL
        CHECK (input_type IN ('TEXT', 'NUMBER', 'SELECT', 'BOOLEAN', 'DATE')),
    unit VARCHAR(20),
    select_options JSONB,
    is_required BOOLEAN NOT NULL DEFAULT false,
    sort_order INT NOT NULL DEFAULT 0,
    UNIQUE (category_id, attr_key)
);

-- 4. Master Safety Device
CREATE TABLE devices (
    id SERIAL PRIMARY KEY,
    device_code VARCHAR(50) NOT NULL UNIQUE,
    category_id INT NOT NULL REFERENCES device_categories(id) ON DELETE RESTRICT,
    department_id INT NOT NULL REFERENCES departments(id) ON DELETE RESTRICT,
    device_type VARCHAR(100) NOT NULL,
    brand VARCHAR(100),
    home_location_id INT REFERENCES locations(id) ON DELETE SET NULL,
    home_location_text TEXT,
    current_location_id INT NOT NULL REFERENCES locations(id) ON DELETE RESTRICT,
    current_department_id INT NOT NULL REFERENCES departments(id) ON DELETE RESTRICT,
    status VARCHAR(25) NOT NULL
        CHECK (status IN ('ACTIVE', 'SPARE', 'MAINTENANCE', 'EXPIRED', 'SCRAPPED')),
    is_spare_pool BOOLEAN NOT NULL DEFAULT false,
    replacing_device_id INT REFERENCES devices(id) ON DELETE SET NULL,
    attributes JSONB NOT NULL DEFAULT '{}'::jsonb,
    expired_at DATE,
    last_inspected_at TIMESTAMPTZ,
    notes TEXT,
    created_by INT REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (replacing_device_id IS NULL OR replacing_device_id <> id)
);

-- 5. Riwayat Pergerakan & Pergantian Sementara
CREATE TABLE device_movements (
    id SERIAL PRIMARY KEY,
    movement_group_id UUID,
    device_id INT NOT NULL REFERENCES devices(id) ON DELETE RESTRICT,
    movement_type VARCHAR(30) NOT NULL CHECK (
        movement_type IN (
            'INITIAL_PLACEMENT',
            'RELOCATION',
            'PULL_FOR_MAINTENANCE',
            'TEMP_REPLACEMENT_IN',
            'PERMANENT_REPLACEMENT_IN',
            'RETURN_TO_SERVICE',
            'RETURN_TO_SPARE',
            'SCRAP'
        )
    ),
    replacement_nature VARCHAR(15) CHECK (replacement_nature IN ('TEMPORARY', 'PERMANENT')),
    from_location_id INT REFERENCES locations(id) ON DELETE SET NULL,
    to_location_id INT NOT NULL REFERENCES locations(id) ON DELETE RESTRICT,
    related_device_id INT REFERENCES devices(id) ON DELETE SET NULL,
    reason TEXT NOT NULL,
    moved_by INT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    moved_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Template Checklist, Log Inspeksi, & Double Check SHE
CREATE TABLE inspection_checklist_templates (
    id SERIAL PRIMARY KEY,
    category_id INT NOT NULL REFERENCES device_categories(id) ON DELETE CASCADE,
    item_code VARCHAR(50) NOT NULL,
    item_label VARCHAR(150) NOT NULL,
    description TEXT,
    sort_order INT NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT true,
    UNIQUE (category_id, item_code)
);

CREATE TABLE inspections (
    id SERIAL PRIMARY KEY,
    device_id INT NOT NULL REFERENCES devices(id) ON DELETE RESTRICT,
    location_id_snapshot INT NOT NULL REFERENCES locations(id) ON DELETE RESTRICT,
    department_id_snapshot INT NOT NULL REFERENCES departments(id) ON DELETE RESTRICT,
    inspection_period VARCHAR(7) NOT NULL,
    requires_double_check BOOLEAN NOT NULL,
    status VARCHAR(30) NOT NULL CHECK (
        status IN (
            'PENDING_SHE_VERIFICATION',
            'VERIFIED',
            'REJECTED',
            'COMPLETED'
        )
    ),
    overall_condition VARCHAR(20) NOT NULL
        CHECK (overall_condition IN ('GOOD', 'NEEDS_ATTENTION', 'CRITICAL')),
    inspector_id INT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    inspected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    inspector_notes TEXT,
    she_verifier_id INT REFERENCES users(id) ON DELETE RESTRICT,
    she_verified_at TIMESTAMPTZ,
    she_decision VARCHAR(20) CHECK (she_decision IN ('APPROVED', 'REJECTED')),
    she_notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE inspection_items (
    id SERIAL PRIMARY KEY,
    inspection_id INT NOT NULL REFERENCES inspections(id) ON DELETE CASCADE,
    template_item_id INT REFERENCES inspection_checklist_templates(id) ON DELETE SET NULL,
    item_label_snapshot VARCHAR(150) NOT NULL,
    description_snapshot TEXT,
    result VARCHAR(15) NOT NULL CHECK (result IN ('OK', 'NOT_OK', 'NA')),
    notes TEXT
);

-- 7. Indeks Pendukung Performa
CREATE INDEX idx_locations_department ON locations(department_id);
CREATE INDEX idx_users_role ON users(role_id);
CREATE INDEX idx_devices_category ON devices(category_id);
CREATE INDEX idx_devices_current_location ON devices(current_location_id);
CREATE INDEX idx_devices_current_dept ON devices(current_department_id);
CREATE INDEX idx_devices_department ON devices(department_id);
CREATE INDEX idx_devices_status ON devices(status);
CREATE INDEX idx_devices_expired_at ON devices(expired_at) WHERE expired_at IS NOT NULL;
CREATE INDEX idx_devices_replacing ON devices(replacing_device_id) WHERE replacing_device_id IS NOT NULL;
CREATE INDEX idx_movements_device_date ON device_movements(device_id, moved_at DESC);
CREATE INDEX idx_movements_group ON device_movements(movement_group_id) WHERE movement_group_id IS NOT NULL;
CREATE INDEX idx_inspections_period_status ON inspections(inspection_period, status);
CREATE INDEX idx_inspections_device_period ON inspections(device_id, inspection_period);

-- Satu perangkat maksimal 1 inspeksi aktif per periode bulanan (hasil REJECTED boleh diulang)
CREATE UNIQUE INDEX uq_active_inspection_per_period
    ON inspections(device_id, inspection_period)
    WHERE status <> 'REJECTED';
```

### Catatan Desain Skema
- **Atribut Spesifik Kategori (`category_attribute_definitions` + `devices.attributes`)**: Kombinasi tabel definisi ternormalisasi dan kolom `JSONB` menghindari kebutuhan `ALTER TABLE` setiap kali pabrik menambah kategori atau atribut baru, sekaligus menghindari query join EAV yang rumit pada tabel master device.
- **Snapshot pada Inspeksi**: `location_id_snapshot`, `department_id_snapshot`, dan `item_label_snapshot` menjaga keutuhan data historis jika di kemudian hari lokasi perangkat berubah atau label checklist diedit.
- **Pelacakan Cadangan (`is_spare_pool` + `replacing_device_id`)**: Menjawab langsung pertanyaan operasional di lapangan ("APAR `AP-CAD-03` sekarang sedang terpasang di mana dan menggantikan unit yang mana?").

## 7. Usulan Struktur Folder Proyek Next.js

Struktur dibuat datar, jelas, dan memisahkan antara halaman (`app`), komponen UI (`components`), query baca (`lib/queries`), mutasi (`actions`), dan file SQL (`db`).

```text
she-integrated-system/
├── db/
│   ├── migrations/
│   │   └── 001_initial_schema.sql
│   └── seed.sql
├── src/
│   ├── app/
│   │   ├── (auth)/
│   │   │   └── login/
│   │   │       └── page.tsx            # Halaman login internal pabrik
│   │   ├── (dashboard)/
│   │   │   ├── layout.tsx              # Auth guard + AppShell sesuai permission
│   │   │   ├── page.tsx                # Dashboard monitoring & ringkasan
│   │   │   ├── devices/
│   │   │   │   ├── page.tsx            # Daftar master device & filter kategori/dept/status
│   │   │   │   ├── new/
│   │   │   │   │   └── page.tsx        # Tambah device baru (form atribut dinamis)
│   │   │   │   └── [id]/
│   │   │   │       └── page.tsx        # Detail device, edit data, histori inspeksi & gerak
│   │   │   ├── movements/
│   │   │   │   └── page.tsx            # Halaman pergerakan, swap cadangan, & pengembalian
│   │   │   ├── inspections/
│   │   │   │   ├── page.tsx            # Daftar inspeksi + tab antrean verifikasi SHE
│   │   │   │   ├── new/
│   │   │   │   │   └── page.tsx        # Form checklist pengecekan unit
│   │   │   │   └── [id]/
│   │   │   │       └── page.tsx        # Detail inspeksi + form konfirmasi/tolak SHE
│   │   │   ├── reports/
│   │   │   │   └── page.tsx            # Report ringkas periode/departemen + tombol export
│   │   │   └── admin/
│   │   │       ├── page.tsx            # Ringkasan SuperUser Control Panel
│   │   │       ├── roles/
│   │   │       │   └── page.tsx        # Matriks permission per role
│   │   │       ├── users/
│   │   │       │   └── page.tsx        # Kelola user & override permission per user
│   │   │       └── master/
│   │   │           └── page.tsx        # Kelola kategori, atribut, checklist, dept, lokasi
│   │   ├── api/
│   │   │   ├── auth/
│   │   │   │   ├── login/route.ts
│   │   │   │   └── logout/route.ts
│   │   │   └── reports/
│   │   │       └── export/route.ts     # Download laporan CSV
│   │   ├── globals.css
│   │   └── layout.tsx
│   ├── components/
│   │   ├── layout/
│   │   │   ├── AppShell.tsx            # Kerangka sidebar & header standar
│   │   │   └── SidebarNav.tsx          # Item navigasi terfilter permission user
│   │   ├── devices/
│   │   │   └── DeviceForm.tsx          # Form master device + render field spesifik kategori
│   │   ├── movements/
│   │   │   └── MovementActionForm.tsx  # Form pindah lokasi / swap unit cadangan / restore
│   │   ├── inspections/
│   │   │   ├── InspectionForm.tsx      # Form input checklist PIC
│   │   │   └── SheVerifyForm.tsx       # Panel konfirmasi / penolakan PIC SHE
│   │   └── ui/
│   │       ├── DataTable.tsx           # Komponen tabel standar yang rapi
│   │       ├── PageHeader.tsx          # Judul halaman & tombol aksi utama
│   │       └── StatusBadge.tsx         # Badge status dengan label teks jelas
│   ├── lib/
│   │   ├── db.ts                       # Koneksi pool PostgreSQL (pg) & helper transaksi
│   │   ├── auth.ts                     # Verifikasi cookie sesi & getCurrentUser()
│   │   ├── permissions.ts              # Resolusi permission efektif (role + user override)
│   │   └── queries/                    # Query baca (SELECT) per domain
│   │       ├── admin.ts
│   │       ├── dashboard.ts
│   │       ├── devices.ts
│   │       ├── inspections.ts
│   │       └── movements.ts
│   ├── actions/                        # Server Actions (INSERT/UPDATE/DELETE) + guard izin
│   │   ├── admin.ts
│   │   ├── devices.ts
│   │   ├── inspections.ts
│   │   └── movements.ts
│   └── types/
│       └── index.ts                    # Tipe TypeScript domain, status, & konstanta permission
├── .env.example
├── next.config.ts
├── package.json
├── tsconfig.json
└── SPEC.md
```

## 8. Tahapan Eksekusi Implementasi Berikutnya

Setelah spesifikasi ini disetujui, pembangunan dilakukan bertahap agar terkontrol:

1. **Tahap 1 - Fondasi Proyek & Database**: Setup Next.js + Tailwind CSS, koneksi PostgreSQL, jalankan migrasi SQL & data seed (role bawaan, permission, departemen, kategori APAR/Hydrant/Eyewash/Tandu, akun SuperUser awal).
2. **Tahap 2 - Autentikasi & SuperUser Control Panel**: Halaman login, helper guard permission, serta halaman admin untuk mengatur role, user, matriks hak akses, dan master kategori/lokasi.
3. **Tahap 3 - Master Data Safety Device**: CRUD unit keselamatan beserta form atribut spesifik per kategori.
4. **Tahap 4 - Pergerakan & Pergantian Unit**: Fitur pindah lokasi, tarik unit expired & pasang unit cadangan (swap), serta pengembalian ke posisi awal.
5. **Tahap 5 - Inspeksi & Double Check**: Form checklist dinamis per kategori, alur 2 tahap untuk APAR/Eyewash/Tandu, dan antrean verifikasi tim SHE.
6. **Tahap 6 - Dashboard Monitoring & Report Ringkas**: Rekap status perangkat, kepatuhan pengecekan bulanan, daftar pergantian aktif, dan export CSV.

## 9. Konfigurasi Email Pemulihan Password

1. Salin `.env.example` menjadi `.env.local`, lalu atur `DATABASE_URL` agar sesuai dengan kredensial PostgreSQL lokal. Jalankan `npm run db:setup` untuk menerapkan seluruh migrasi dan menyiapkan akun awal.
2. Atur `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, dan `SMTP_FROM`. Port `587` menggunakan STARTTLS; port `465` menggunakan TLS langsung.
3. Untuk pengujian dengan Gmail, aktifkan Verifikasi 2 Langkah pada akun Google, lalu buat App Password dari pengaturan keamanan akun. Masukkan App Password 16 karakter pada `SMTP_PASS`, bukan password login Gmail biasa.
4. Simpan `.env.local` hanya di lingkungan lokal/server dan jangan commit kredensial. Akun seed memakai alamat `@pabrik.local`; ubah email akun ke alamat yang dapat menerima email melalui Control Panel sebelum menguji OTP.
5. Seed setup mengatur password akun bawaan ke `Super123` untuk `superuser`, `She12345` untuk `she.pic`, `Prd12345` untuk `prd.pic`, dan `View1234` untuk `viewer`. Semua password memenuhi aturan minimal 8 karakter, satu huruf besar, satu huruf kecil, dan satu angka. Menjalankan seed setup akan mengatur ulang password akun bawaan; jangan jalankan pada database produksi yang menyimpan akun aktif.
