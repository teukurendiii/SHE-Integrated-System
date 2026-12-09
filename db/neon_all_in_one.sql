-- Consolidated schema and essential seed data for Neon SQL Editor. Safe to re-run.

BEGIN;

-- Migration 001_initial_schema.sql
CREATE TABLE IF NOT EXISTS departments (
    id SERIAL PRIMARY KEY,
    code VARCHAR(20) NOT NULL UNIQUE,
    name VARCHAR(100) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS locations (
    id SERIAL PRIMARY KEY,
    department_id INT NOT NULL REFERENCES departments(id) ON DELETE RESTRICT,
    code VARCHAR(30) NOT NULL UNIQUE,
    name VARCHAR(150) NOT NULL,
    location_type VARCHAR(20) NOT NULL
        CHECK (location_type IN ('OPERATIONAL', 'STORAGE', 'VENDOR')),
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS roles (
    id SERIAL PRIMARY KEY,
    code VARCHAR(50) NOT NULL UNIQUE,
    name VARCHAR(100) NOT NULL,
    description TEXT,
    is_system BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS users (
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

CREATE TABLE IF NOT EXISTS permissions (
    id SERIAL PRIMARY KEY,
    code VARCHAR(80) NOT NULL UNIQUE,
    module VARCHAR(50) NOT NULL,
    action_type VARCHAR(20) NOT NULL
        CHECK (action_type IN ('MENU', 'VIEW', 'CREATE', 'UPDATE', 'DELETE', 'APPROVE', 'EXPORT')),
    label VARCHAR(120) NOT NULL,
    description TEXT,
    sort_order INT NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS role_permissions (
    role_id INT NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    permission_id INT NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
    is_allowed BOOLEAN NOT NULL DEFAULT false,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE IF NOT EXISTS user_permission_overrides (
    user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    permission_id INT NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
    effect VARCHAR(10) NOT NULL CHECK (effect IN ('ALLOW', 'DENY')),
    updated_by INT REFERENCES users(id) ON DELETE SET NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, permission_id)
);

CREATE TABLE IF NOT EXISTS device_categories (
    id SERIAL PRIMARY KEY,
    code VARCHAR(30) NOT NULL UNIQUE,
    name VARCHAR(100) NOT NULL,
    requires_double_check BOOLEAN NOT NULL DEFAULT false,
    inspection_interval_days INT NOT NULL DEFAULT 30,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS category_attribute_definitions (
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

CREATE TABLE IF NOT EXISTS devices (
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

CREATE TABLE IF NOT EXISTS device_movements (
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

CREATE TABLE IF NOT EXISTS inspection_checklist_templates (
    id SERIAL PRIMARY KEY,
    category_id INT NOT NULL REFERENCES device_categories(id) ON DELETE CASCADE,
    item_code VARCHAR(50) NOT NULL,
    item_label VARCHAR(150) NOT NULL,
    description TEXT,
    sort_order INT NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT true,
    UNIQUE (category_id, item_code)
);

CREATE TABLE IF NOT EXISTS inspections (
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

CREATE TABLE IF NOT EXISTS inspection_items (
    id SERIAL PRIMARY KEY,
    inspection_id INT NOT NULL REFERENCES inspections(id) ON DELETE CASCADE,
    template_item_id INT REFERENCES inspection_checklist_templates(id) ON DELETE SET NULL,
    item_label_snapshot VARCHAR(150) NOT NULL,
    description_snapshot TEXT,
    result VARCHAR(15) NOT NULL CHECK (result IN ('OK', 'NOT_OK', 'NA')),
    notes TEXT
);

CREATE INDEX IF NOT EXISTS idx_locations_department ON locations(department_id);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role_id);
CREATE INDEX IF NOT EXISTS idx_devices_category ON devices(category_id);
CREATE INDEX IF NOT EXISTS idx_devices_current_location ON devices(current_location_id);
CREATE INDEX IF NOT EXISTS idx_devices_current_dept ON devices(current_department_id);
CREATE INDEX IF NOT EXISTS idx_devices_department ON devices(department_id);
CREATE INDEX IF NOT EXISTS idx_devices_status ON devices(status);
CREATE INDEX IF NOT EXISTS idx_devices_expired_at ON devices(expired_at) WHERE expired_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_devices_replacing ON devices(replacing_device_id) WHERE replacing_device_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_movements_device_date ON device_movements(device_id, moved_at DESC);
CREATE INDEX IF NOT EXISTS idx_movements_group ON device_movements(movement_group_id) WHERE movement_group_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_inspections_period_status ON inspections(inspection_period, status);
CREATE INDEX IF NOT EXISTS idx_inspections_device_period ON inspections(device_id, inspection_period);

CREATE UNIQUE INDEX IF NOT EXISTS uq_active_inspection_per_period
    ON inspections(device_id, inspection_period)
    WHERE status <> 'REJECTED';

-- Migration 002_password_reset_otp.sql
ALTER TABLE users
    ADD COLUMN IF NOT EXISTS email VARCHAR(150);

CREATE INDEX IF NOT EXISTS idx_users_email_lower
    ON users (LOWER(email))
    WHERE email IS NOT NULL;

CREATE TABLE IF NOT EXISTS password_reset_otps (
    user_id INT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    otp_hash TEXT NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    attempt_count SMALLINT NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
    max_attempts SMALLINT NOT NULL DEFAULT 5 CHECK (max_attempts > 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_password_reset_otps_expires
    ON password_reset_otps(expires_at);

-- Migration 003_device_home_location_and_unused_fields.sql
ALTER TABLE devices
    ADD COLUMN IF NOT EXISTS home_location_text TEXT;

UPDATE devices d
SET home_location_text = l.name
FROM locations l
WHERE d.home_location_id = l.id
  AND d.home_location_text IS NULL;

ALTER TABLE devices
    DROP COLUMN IF EXISTS serial_number,
    DROP COLUMN IF EXISTS manufactured_at;

-- Base departments and categories required by migration 004
INSERT INTO departments (code, name) VALUES
  ('SHE', 'Safety, Health & Environment'),
  ('PRD', 'Produksi'),
  ('WHS', 'Warehouse'),
  ('ENG', 'Engineering & Maintenance')
ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name;

INSERT INTO device_categories (code, name, requires_double_check, inspection_interval_days) VALUES
  ('APAR', 'APAR (Alat Pemadam Api Ringan)', true, 30),
  ('HYDRANT', 'Hydrant', false, 30),
  ('EYEWASH', 'Eyewash Station', true, 30),
  ('TANDU', 'Tandu Darurat', true, 30)
ON CONFLICT (code) DO UPDATE SET
  name = EXCLUDED.name,
  requires_double_check = EXCLUDED.requires_double_check,
  inspection_interval_days = EXCLUDED.inspection_interval_days;

INSERT INTO category_attribute_definitions
  (category_id, attr_key, attr_label, input_type, unit, select_options, is_required, sort_order)
SELECT c.id, v.attr_key, v.attr_label, v.input_type, v.unit, v.select_options::jsonb, v.is_required, v.sort_order
FROM (VALUES
  ('APAR', 'weight_kg', 'Berat Tabung', 'NUMBER', 'kg', NULL, true, 1),
  ('HYDRANT', 'placement_type', 'Penempatan', 'SELECT', NULL, '["INDOOR","OUTDOOR"]', true, 1),
  ('EYEWASH', 'water_source', 'Sumber Air', 'SELECT', NULL, '["PLUMBING","PORTABLE_TANK"]', true, 1),
  ('TANDU', 'stretcher_type', 'Tipe Tandu', 'SELECT', NULL, '["LIPAT","BASKET","SCOOP"]', true, 1)
) AS v(category_code, attr_key, attr_label, input_type, unit, select_options, is_required, sort_order)
JOIN device_categories c ON c.code = v.category_code
ON CONFLICT (category_id, attr_key) DO UPDATE SET
  attr_label = EXCLUDED.attr_label, input_type = EXCLUDED.input_type, unit = EXCLUDED.unit,
  select_options = EXCLUDED.select_options, is_required = EXCLUDED.is_required, sort_order = EXCLUDED.sort_order;

-- Migration 004_device_departments_and_category_checklists.sql
ALTER TABLE devices
    ADD COLUMN IF NOT EXISTS department_id INT;

UPDATE devices
SET department_id = current_department_id
WHERE department_id IS NULL;

ALTER TABLE devices
    ALTER COLUMN department_id SET NOT NULL;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'devices_department_id_fkey'
          AND conrelid = 'devices'::regclass
    ) THEN
        ALTER TABLE devices
            ADD CONSTRAINT devices_department_id_fkey
            FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE RESTRICT;
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_devices_department ON devices(department_id);

ALTER TABLE inspection_items
    ADD COLUMN IF NOT EXISTS description_snapshot TEXT;

UPDATE devices d
SET device_type = CASE
    WHEN LOWER(d.device_type) LIKE '%portable%' THEN 'Portable'
    ELSE 'Standing'
END
FROM device_categories c
WHERE d.category_id = c.id
  AND c.code = 'EYEWASH';

UPDATE devices d
SET expired_at = NULL,
    is_spare_pool = false
FROM device_categories c
WHERE d.category_id = c.id
  AND c.code <> 'APAR';

UPDATE device_categories
SET requires_double_check = true
WHERE code IN ('APAR', 'EYEWASH', 'TANDU');

UPDATE device_categories
SET requires_double_check = false
WHERE code = 'HYDRANT';

UPDATE category_attribute_definitions a
SET is_required = true
FROM device_categories c
WHERE a.category_id = c.id
  AND (
      (c.code = 'EYEWASH' AND a.attr_key = 'water_source')
      OR (c.code = 'HYDRANT' AND a.attr_key = 'placement_type')
      OR (c.code = 'TANDU' AND a.attr_key = 'stretcher_type')
  );

INSERT INTO category_attribute_definitions
    (category_id, attr_key, attr_label, input_type, unit, is_required, sort_order)
SELECT id, 'supply_capacity_l', 'Kapasitas Sumber Air', 'NUMBER', 'L', false, 2
FROM device_categories
WHERE code = 'EYEWASH'
ON CONFLICT (category_id, attr_key) DO UPDATE
SET attr_label = EXCLUDED.attr_label,
    input_type = EXCLUDED.input_type,
    unit = EXCLUDED.unit,
    is_required = EXCLUDED.is_required,
    sort_order = EXCLUDED.sort_order;

INSERT INTO category_attribute_definitions
    (category_id, attr_key, attr_label, input_type, unit, is_required, sort_order)
SELECT id, 'design_pressure_bar', 'Tekanan Desain', 'NUMBER', 'bar', false, 2
FROM device_categories
WHERE code = 'HYDRANT'
ON CONFLICT (category_id, attr_key) DO UPDATE
SET attr_label = EXCLUDED.attr_label,
    input_type = EXCLUDED.input_type,
    unit = EXCLUDED.unit,
    is_required = EXCLUDED.is_required,
    sort_order = EXCLUDED.sort_order;

INSERT INTO category_attribute_definitions
    (category_id, attr_key, attr_label, input_type, unit, is_required, sort_order)
SELECT id, 'hose_length_m', 'Panjang Selang', 'NUMBER', 'm', false, 3
FROM device_categories
WHERE code = 'HYDRANT'
ON CONFLICT (category_id, attr_key) DO UPDATE
SET attr_label = EXCLUDED.attr_label,
    input_type = EXCLUDED.input_type,
    unit = EXCLUDED.unit,
    is_required = EXCLUDED.is_required,
    sort_order = EXCLUDED.sort_order;

INSERT INTO category_attribute_definitions
    (category_id, attr_key, attr_label, input_type, unit, is_required, sort_order)
SELECT id, 'safe_working_load_kg', 'Kapasitas Beban Aman', 'NUMBER', 'kg', false, 2
FROM device_categories
WHERE code = 'TANDU'
ON CONFLICT (category_id, attr_key) DO UPDATE
SET attr_label = EXCLUDED.attr_label,
    input_type = EXCLUDED.input_type,
    unit = EXCLUDED.unit,
    is_required = EXCLUDED.is_required,
    sort_order = EXCLUDED.sort_order;

INSERT INTO inspection_checklist_templates
    (category_id, item_code, item_label, description, sort_order)
SELECT c.id, v.item_code, v.item_label, v.description, v.sort_order
FROM (
    VALUES
        ('APAR', 'APAR_ACCESS', 'Akses, Titik Pasang & Rambu', 'Unit berada di titik yang ditetapkan, tidak terhalang, rambu terlihat dan bracket kokoh.', 1),
        ('APAR', 'APAR_BODY', 'Integritas Tabung & Bracket', 'Tabung, handle dan bracket terpasang aman, tanpa penyok berat, korosi atau kerusakan; label petunjuk terbaca.', 2),
        ('APAR', 'APAR_PRESSURE', 'Tekanan atau Bobot Isi', 'Gauge berada pada rentang operasi; untuk CO2, timbang sesuai batas pabrikan dan catat hasilnya.', 3),
        ('APAR', 'APAR_PIN', 'Pin Pengaman & Segel', 'Pin pengaman terpasang, segel utuh dan tuas tidak rusak.', 4),
        ('APAR', 'APAR_HOSE', 'Selang, Nozzle & Horn', 'Selang dan nozzle atau horn terpasang, tidak retak, tersumbat atau berubah bentuk.', 5),
        ('APAR', 'APAR_LEAK', 'Kebocoran Media atau Propelan', 'Tidak ada kebocoran, residu abnormal atau kerusakan pada valve dan sambungan.', 6),
        ('APAR', 'APAR_SERVICE', 'Jadwal Servis / Refill', 'Tanggal inspeksi dan servis berikutnya pada label belum lewat serta jadwalnya tercatat.', 7),
        ('APAR', 'APAR_TAG', 'Identitas & Catatan Inspeksi', 'Kode unit, tanggal dan pemeriksa pada tag terbaca serta cocok dengan catatan inspeksi periode ini.', 8),
        ('EYEWASH', 'EW_ACCESS', 'Akses, Titik Pasang & Rambu', 'Eyewash mudah dijangkau, jalur bebas hambatan dan rambu terlihat dari area kerja.', 1),
        ('EYEWASH', 'EW_FIXTURE', 'Bowl, Nozzle & Struktur', 'Bowl, nozzle dan fixture terpasang kuat, bersih, utuh dan bebas korosi atau kontaminasi.', 2),
        ('EYEWASH', 'EW_CAP', 'Penutup Debu Nozzle', 'Penutup bersih, terpasang dan dapat terlepas saat aktivasi tanpa menyumbat pola semprotan.', 3),
        ('EYEWASH', 'EW_FLOW', 'Aktivasi & Aliran Kedua Nozzle', 'Aktivasi berjalan tanpa hambatan; kedua nozzle mengalir stabil dan air tampak jernih.', 4),
        ('EYEWASH', 'EW_SUPPLY', 'Sumber Air & Katup Suplai', 'Katup suplai terbuka dan sumber air mencukupi; untuk unit portable, isi dan masa pakai larutan sesuai petunjuk pabrikan.', 5),
        ('EYEWASH', 'EW_DRAIN', 'Drainase & Kebersihan Area', 'Drain berfungsi, tidak ada genangan atau tumpahan yang tidak terkendali dan area tetap higienis setelah uji aktivasi.', 6),
        ('EYEWASH', 'EW_TAG', 'Identitas & Catatan Pemeliharaan', 'Kode unit, tanggal dan pemeriksa tercatat; jadwal aktivasi/pemeliharaan berkala dapat ditelusuri.', 7),
        ('HYDRANT', 'HY_ACCESS', 'Akses, Jarak Bebas & Rambu', 'Hydrant dan jalur pendekatan bebas hambatan; rambu serta nomor unit terlihat.', 1),
        ('HYDRANT', 'HY_PRESSURE', 'Tekanan & Kesiapan Aliran', 'Bacaan gauge berada dalam rentang desain; hasil uji aliran/tekanan terakhir dicatat. Uji operasi mengikuti prosedur oleh petugas berwenang.', 2),
        ('HYDRANT', 'HY_VALVE', 'Valve, Handwheel & Kebocoran', 'Posisi valve sesuai kondisi siap pakai; handwheel utuh dan tidak tampak kebocoran atau korosi pada sambungan.', 3),
        ('HYDRANT', 'HY_HOSE', 'Selang Hydrant', 'Selang tersedia, kering dan tanpa retak, aus, kebocoran atau kerusakan yang menghambat penggelaran.', 4),
        ('HYDRANT', 'HY_COUPLING', 'Coupling, Thread & Gasket', 'Coupling lengkap, ulir tidak rusak dan gasket tersedia serta sesuai dengan pasangan sambungan.', 5),
        ('HYDRANT', 'HY_NOZZLE', 'Nozzle & Pengatur Semprotan', 'Nozzle tersedia, bersih dan tidak tersumbat; pengatur semprotan bergerak sesuai petunjuk pabrikan.', 6),
        ('HYDRANT', 'HY_CABINET', 'Box, Pintu & Kelengkapan', 'Box/pilar kokoh, pintu dapat dibuka dan seluruh kelengkapan serta label inspeksi tersedia.', 7),
        ('HYDRANT', 'HY_DRAIN', 'Drainase & Pengendalian Limpasan', 'Drain tidak tersumbat; area tidak tergenang dan limpasan dari uji berkala diarahkan tanpa mencemari area kerja.', 8),
        ('HYDRANT', 'HY_TAG', 'Identitas & Rekaman Uji', 'Kode unit, tanggal, pemeriksa serta rekaman inspeksi dan pengujian dapat ditelusuri.', 9),
        ('TANDU', 'TD_ACCESS', 'Penyimpanan & Akses', 'Tandu berada pada tempat yang ditandai, mudah diambil dan jalur evakuasi tidak terhalang.', 1),
        ('TANDU', 'TD_FRAME', 'Rangka, Handle & Sambungan', 'Rangka, handle dan sambungan kuat; tidak bengkok, retak, korosi berat atau memiliki sisi tajam.', 2),
        ('TANDU', 'TD_HINGE', 'Engsel & Mekanisme Lipat', 'Engsel bergerak baik tanpa kelonggaran berlebih; mekanisme lipat tidak macet.', 3),
        ('TANDU', 'TD_LOCKS', 'Pengunci & Pin Pengaman', 'Pengunci, pin dan latch mengunci penuh serta tetap terkunci saat diberi beban uji sesuai prosedur.', 4),
        ('TANDU', 'TD_BELT', 'Strap, Buckle & Pengikat', 'Strap dan buckle lengkap, terkunci, tidak aus, sobek atau berubah bentuk.', 5),
        ('TANDU', 'TD_SURFACE', 'Matras / Canvas', 'Matras atau canvas terpasang, tidak sobek dan tidak memiliki kerusakan yang mengganggu penopangan.', 6),
        ('TANDU', 'TD_HYGIENE', 'Kebersihan & Higiene', 'Permukaan bersih, kering dan telah dibersihkan/disinfeksi sesuai prosedur setelah digunakan; tidak ada kontaminasi.', 7),
        ('TANDU', 'TD_TAG', 'Identitas & Catatan Inspeksi', 'Kode unit, tanggal dan pemeriksa pada tag tercatat serta cocok dengan rekaman inspeksi.', 8)
) AS v(category_code, item_code, item_label, description, sort_order)
JOIN device_categories c ON c.code = v.category_code
ON CONFLICT (category_id, item_code) DO UPDATE
SET item_label = EXCLUDED.item_label,
    description = EXCLUDED.description,
    sort_order = EXCLUDED.sort_order,
    is_active = true;

-- Default locations and application access data
INSERT INTO locations (department_id, code, name, location_type)
SELECT d.id, v.code, v.name, v.location_type
FROM (VALUES
  ('SHE', 'LOC-SHE-GUDANG', 'Gudang SHE - Rak Cadangan', 'STORAGE'),
  ('SHE', 'LOC-VENDOR-REFILL', 'Vendor Refill APAR Eksternal', 'VENDOR'),
  ('PRD', 'LOC-PRD-L1A', 'Line 1 - Pintu Timur', 'OPERATIONAL'),
  ('PRD', 'LOC-PRD-L2B', 'Line 2 - Area Panel Listrik', 'OPERATIONAL'),
  ('WHS', 'LOC-WHS-DOCK', 'Loading Dock Utama', 'OPERATIONAL'),
  ('ENG', 'LOC-ENG-WORKSHOP', 'Workshop Maintenance', 'OPERATIONAL')
) AS v(department_code, code, name, location_type)
JOIN departments d ON d.code = v.department_code
ON CONFLICT (code) DO UPDATE SET
  department_id = EXCLUDED.department_id, name = EXCLUDED.name, location_type = EXCLUDED.location_type;

INSERT INTO roles (code, name, description, is_system) VALUES
  ('SUPERUSER', 'SuperUser', 'Akses penuh seluruh sistem dan pengaturan hak akses', true),
  ('SHE_PIC', 'PIC Tim SHE', 'Mengelola device, pergerakan, verifikasi dan laporan', true),
  ('DEPT_PIC', 'PIC Departemen', 'Melihat device area dan input pengecekan departemen', true),
  ('VIEWER', 'Management / Viewer', 'Hanya melihat dashboard dan laporan', true)
ON CONFLICT (code) DO UPDATE SET
  name = EXCLUDED.name, description = EXCLUDED.description, is_system = EXCLUDED.is_system;

INSERT INTO permissions (code, module, action_type, label, description, sort_order) VALUES
  ('dashboard.view', 'Dashboard', 'MENU', 'Lihat Dashboard Monitoring', 'Akses halaman ringkasan monitoring pabrik', 10),
  ('device.view', 'Master Device', 'VIEW', 'Lihat Data Safety Device', 'Melihat daftar dan detail master safety device', 20),
  ('device.create', 'Master Device', 'CREATE', 'Tambah Safety Device', 'Menambahkan unit safety device baru', 21),
  ('device.update', 'Master Device', 'UPDATE', 'Edit Safety Device', 'Mengubah spesifikasi dan data safety device', 22),
  ('device.delete', 'Master Device', 'DELETE', 'Nonaktifkan / Hapus Safety Device', 'Menandai device afkir atau menghapus data', 23),
  ('movement.view', 'Pergerakan', 'VIEW', 'Lihat Riwayat Pergerakan', 'Melihat log perpindahan unit', 30),
  ('movement.create', 'Pergerakan', 'CREATE', 'Catat Pergerakan / Pergantian', 'Mencatat mutasi lokasi, swap cadangan dan pengembalian unit', 31),
  ('inspection.view', 'Inspeksi', 'VIEW', 'Lihat Data Inspeksi', 'Melihat jadwal, riwayat dan status verifikasi inspeksi', 40),
  ('inspection.create', 'Inspeksi', 'CREATE', 'Input Cek Departemen / Standar', 'Mengisi checklist inspeksi', 41),
  ('inspection.verify_she', 'Inspeksi', 'APPROVE', 'Double Check PIC SHE', 'Mengonfirmasi atau menolak hasil cek departemen', 42),
  ('report.view', 'Laporan', 'VIEW', 'Akses Halaman Laporan', 'Melihat rekap laporan kondisi dan kepatuhan', 50),
  ('report.export', 'Laporan', 'EXPORT', 'Export Laporan CSV', 'Mengunduh laporan dalam format CSV', 51),
  ('admin.users', 'Administrasi', 'UPDATE', 'Kelola User & Override Izin', 'Membuat user, mengubah role dan override izin', 60),
  ('admin.roles_permissions', 'Administrasi', 'UPDATE', 'Kelola Role & Matriks Izin', 'Mengatur role dan izin akses', 61),
  ('admin.master_data', 'Administrasi', 'UPDATE', 'Kelola Master Kategori & Lokasi', 'Mengatur kategori, atribut, departemen dan lokasi', 62)
ON CONFLICT (code) DO UPDATE SET
  module = EXCLUDED.module, action_type = EXCLUDED.action_type, label = EXCLUDED.label,
  description = EXCLUDED.description, sort_order = EXCLUDED.sort_order;

INSERT INTO role_permissions (role_id, permission_id, is_allowed)
SELECT r.id, p.id, CASE
  WHEN r.code = 'SUPERUSER' THEN true
  WHEN r.code = 'SHE_PIC' THEN p.code = ANY(ARRAY['dashboard.view','device.view','device.create','device.update','movement.view','movement.create','inspection.view','inspection.create','inspection.verify_she','report.view','report.export'])
  WHEN r.code = 'DEPT_PIC' THEN p.code = ANY(ARRAY['dashboard.view','device.view','movement.view','inspection.view','inspection.create'])
  WHEN r.code = 'VIEWER' THEN p.code = ANY(ARRAY['dashboard.view','device.view','movement.view','inspection.view','report.view'])
  ELSE false END
FROM roles r CROSS JOIN permissions p
WHERE r.code IN ('SUPERUSER','SHE_PIC','DEPT_PIC','VIEWER')
ON CONFLICT (role_id, permission_id) DO NOTHING;

INSERT INTO users (username, full_name, email, password_hash, role_id, department_id)
SELECT 'superuser', 'Administrator SHE', 'superuser@pabrik.local',
  '$2b$10$I4IH1bb2gO4d9ih5aPc0GereGmen70VC9d58Sz1tXesregI4.iO8m', r.id, d.id
FROM roles r CROSS JOIN departments d
WHERE r.code = 'SUPERUSER' AND d.code = 'SHE'
ON CONFLICT DO NOTHING;

-- Migration 005_user_department_scopes.sql
CREATE TABLE IF NOT EXISTS user_department_scopes (
    user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    department_id INT NOT NULL REFERENCES departments(id) ON DELETE CASCADE,
    assigned_by INT REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, department_id)
);

CREATE INDEX IF NOT EXISTS idx_user_department_scopes_department
    ON user_department_scopes(department_id);

INSERT INTO user_department_scopes (user_id, department_id)
SELECT u.id, u.department_id
FROM users u
JOIN roles r ON r.id = u.role_id
WHERE UPPER(r.code) IN ('PIC_PRODUKSI', 'PIC_SHE', 'DEPT_PIC', 'SHE_PIC')
  AND u.department_id IS NOT NULL
ON CONFLICT (user_id, department_id) DO NOTHING;

COMMIT;
