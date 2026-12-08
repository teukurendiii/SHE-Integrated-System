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
