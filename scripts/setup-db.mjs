import fs from "node:fs";
import path from "node:path";
import pg from "pg";
import bcrypt from "bcryptjs";

const { Pool } = pg;

function loadEnvLocal() {
  const envPath = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const idx = trimmed.indexOf("=");
    if (idx === -1) continue;
    const key = trimmed.slice(0, idx).trim();
    const rawValue = trimmed.slice(idx + 1).trim();
    const val =
      rawValue.length >= 2 &&
      ((rawValue.startsWith('"') && rawValue.endsWith('"')) ||
        (rawValue.startsWith("'") && rawValue.endsWith("'")))
        ? rawValue.slice(1, -1)
        : rawValue;
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

loadEnvLocal();

const connectionString =
  process.env.DATABASE_URL ||
  "postgresql://postgres:postgres@localhost:5432/she_integrated_system";

const pool = new Pool({ connectionString });

async function main() {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const migrationsDir = path.join(process.cwd(), "db/migrations");
    const migrations = fs
      .readdirSync(migrationsDir)
      .filter((name) => /^\d+_.+\.sql$/.test(name))
      .sort();
    for (const migration of migrations) {
      const migrationSql = fs.readFileSync(
        path.join(migrationsDir, migration),
        "utf8"
      );
      await client.query(migrationSql);
    }

    // 1. Departments
    const departments = [
      ["SHE", "Safety, Health & Environment"],
      ["PRD", "Produksi"],
      ["WHS", "Warehouse"],
      ["ENG", "Engineering & Maintenance"],
    ];
    for (const [code, name] of departments) {
      await client.query(
        `INSERT INTO departments (code, name) VALUES ($1, $2)
         ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name`,
        [code, name]
      );
    }

    const deptRows = await client.query("SELECT id, code FROM departments");
    const deptByCode = Object.fromEntries(deptRows.rows.map((r) => [r.code, r.id]));

    // 2. Locations
    const locations = [
      ["SHE", "LOC-SHE-GUDANG", "Gudang SHE - Rak Cadangan", "STORAGE"],
      ["SHE", "LOC-VENDOR-REFILL", "Vendor Refill APAR Eksternal", "VENDOR"],
      ["PRD", "LOC-PRD-L1A", "Line 1 - Pintu Timur", "OPERATIONAL"],
      ["PRD", "LOC-PRD-L2B", "Line 2 - Area Panel Listrik", "OPERATIONAL"],
      ["WHS", "LOC-WHS-DOCK", "Loading Dock Utama", "OPERATIONAL"],
      ["ENG", "LOC-ENG-WORKSHOP", "Workshop Maintenance", "OPERATIONAL"],
    ];
    for (const [deptCode, code, name, locType] of locations) {
      await client.query(
        `INSERT INTO locations (department_id, code, name, location_type)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (code) DO UPDATE
           SET department_id = EXCLUDED.department_id,
               name = EXCLUDED.name,
               location_type = EXCLUDED.location_type`,
        [deptByCode[deptCode], code, name, locType]
      );
    }

    const locRows = await client.query("SELECT id, code FROM locations");
    const locByCode = Object.fromEntries(locRows.rows.map((r) => [r.code, r.id]));

    // 3. Roles
    const roles = [
      ["SUPERUSER", "SuperUser", "Akses penuh seluruh sistem dan pengaturan hak akses", true],
      ["SHE_PIC", "PIC Tim SHE", "Mengelola device, pergerakan, verifikasi double check SHE, dan laporan", true],
      ["DEPT_PIC", "PIC Departemen", "Melihat device area dan input pengecekan departemen", true],
      ["VIEWER", "Management / Viewer", "Hanya melihat dashboard dan laporan", true],
    ];
    for (const [code, name, desc, isSystem] of roles) {
      await client.query(
        `INSERT INTO roles (code, name, description, is_system)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (code) DO UPDATE
           SET name = EXCLUDED.name,
               description = EXCLUDED.description`,
        [code, name, desc, isSystem]
      );
    }

    const roleRows = await client.query("SELECT id, code FROM roles");
    const roleByCode = Object.fromEntries(roleRows.rows.map((r) => [r.code, r.id]));

    // 4. Permissions
    const permissions = [
      ["dashboard.view", "Dashboard", "MENU", "Lihat Dashboard Monitoring", "Akses halaman ringkasan monitoring pabrik", 10],
      ["device.view", "Master Device", "VIEW", "Lihat Data Safety Device", "Melihat daftar dan detail master safety device", 20],
      ["device.create", "Master Device", "CREATE", "Tambah Safety Device", "Menambahkan unit safety device baru", 21],
      ["device.update", "Master Device", "UPDATE", "Edit Safety Device", "Mengubah spesifikasi dan data safety device", 22],
      ["device.delete", "Master Device", "DELETE", "Nonaktifkan / Hapus Safety Device", "Menandai device afkir atau menghapus data", 23],
      ["movement.view", "Pergerakan", "VIEW", "Lihat Riwayat Pergerakan", "Melihat log perpindahan dan status pergantian unit", 30],
      ["movement.create", "Pergerakan", "CREATE", "Catat Pergerakan / Pergantian", "Mencatat mutasi lokasi, swap cadangan, dan pengembalian unit", 31],
      ["inspection.view", "Inspeksi", "VIEW", "Lihat Data Inspeksi", "Melihat jadwal, riwayat, dan status verifikasi inspeksi", 40],
      ["inspection.create", "Inspeksi", "CREATE", "Input Cek Departemen / Standar", "Mengisi checklist inspeksi tahap 1 atau inspeksi standar", 41],
      ["inspection.verify_she", "Inspeksi", "APPROVE", "Double Check PIC SHE", "Mengonfirmasi atau menolak hasil cek departemen", 42],
      ["report.view", "Laporan", "VIEW", "Akses Halaman Laporan", "Melihat rekap laporan kondisi dan kepatuhan", 50],
      ["report.export", "Laporan", "EXPORT", "Export Laporan CSV", "Mengunduh laporan dalam format CSV", 51],
      ["admin.users", "Administrasi", "UPDATE", "Kelola User & Override Izin", "Membuat user, ubah role, dan override izin spesifik user", 60],
      ["admin.roles_permissions", "Administrasi", "UPDATE", "Kelola Role & Matriks Izin", "Mengatur role dan izin akses per fitur", 61],
      ["admin.master_data", "Administrasi", "UPDATE", "Kelola Master Kategori & Lokasi", "Mengatur kategori, atribut kategori, departemen, dan lokasi", 62],
    ];
    for (const [code, mod, actionType, label, desc, sortOrder] of permissions) {
      await client.query(
        `INSERT INTO permissions (code, module, action_type, label, description, sort_order)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (code) DO UPDATE
           SET module = EXCLUDED.module,
               action_type = EXCLUDED.action_type,
               label = EXCLUDED.label,
               description = EXCLUDED.description,
               sort_order = EXCLUDED.sort_order`,
        [code, mod, actionType, label, desc, sortOrder]
      );
    }

    const permRows = await client.query("SELECT id, code FROM permissions");
    const permByCode = Object.fromEntries(permRows.rows.map((r) => [r.code, r.id]));

    // Default role permissions (hanya insert jika belum ada agar perubahan SuperUser tidak tertimpa saat seed ulang)
    const defaultRoleMatrix = {
      SUPERUSER: permissions.map((p) => p[0]),
      SHE_PIC: [
        "dashboard.view",
        "device.view",
        "device.create",
        "device.update",
        "movement.view",
        "movement.create",
        "inspection.view",
        "inspection.create",
        "inspection.verify_she",
        "report.view",
        "report.export",
      ],
      DEPT_PIC: [
        "dashboard.view",
        "device.view",
        "movement.view",
        "inspection.view",
        "inspection.create",
      ],
      VIEWER: ["dashboard.view", "device.view", "movement.view", "inspection.view", "report.view"],
    };

    for (const [roleCode, allowedCodes] of Object.entries(defaultRoleMatrix)) {
      const roleId = roleByCode[roleCode];
      const allowedSet = new Set(allowedCodes);
      for (const [permCode, permId] of Object.entries(permByCode)) {
        await client.query(
          `INSERT INTO role_permissions (role_id, permission_id, is_allowed)
           VALUES ($1, $2, $3)
           ON CONFLICT (role_id, permission_id) DO NOTHING`,
          [roleId, permId, allowedSet.has(permCode)]
        );
      }
    }

    // 5. Default Users
    const users = [
      ["superuser", "Administrator SHE", "superuser@pabrik.local", "SUPERUSER", "SHE", "Super123"],
      ["she.pic", "Budi Santoso (PIC SHE)", "she.pic@pabrik.local", "SHE_PIC", "SHE", "She12345"],
      ["prd.pic", "Andi Wijaya (PIC Produksi)", "prd.pic@pabrik.local", "DEPT_PIC", "PRD", "Prd12345"],
      ["viewer", "Manajer Operasional", "viewer@pabrik.local", "VIEWER", null, "View1234"],
    ];
    for (const [username, fullName, email, roleCode, deptCode, password] of users) {
      const passwordHash = bcrypt.hashSync(password, 10);
      await client.query(
        `INSERT INTO users (username, full_name, email, password_hash, role_id, department_id)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (username) DO UPDATE
           SET password_hash = EXCLUDED.password_hash`,
        [
          username,
          fullName,
          email,
          passwordHash,
          roleByCode[roleCode],
          deptCode ? deptByCode[deptCode] : null,
        ]
      );
    }

    const suRow = await client.query("SELECT id FROM users WHERE username = 'superuser'");
    const superuserId = suRow.rows[0].id;

    // 6. Device Categories & Attributes
    const categories = [
      ["APAR", "APAR (Alat Pemadam Api Ringan)", true, 30],
      ["HYDRANT", "Hydrant", false, 30],
      ["EYEWASH", "Eyewash Station", true, 30],
      ["TANDU", "Tandu Darurat", true, 30],
    ];
    for (const [code, name, doubleCheck, interval] of categories) {
      await client.query(
        `INSERT INTO device_categories (code, name, requires_double_check, inspection_interval_days)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (code) DO UPDATE
           SET name = EXCLUDED.name,
               requires_double_check = EXCLUDED.requires_double_check`,
        [code, name, doubleCheck, interval]
      );
    }

    const catRows = await client.query("SELECT id, code FROM device_categories");
    const catByCode = Object.fromEntries(catRows.rows.map((r) => [r.code, r.id]));

    const catAttrs = [
      ["APAR", "weight_kg", "Berat Tabung", "NUMBER", "kg", null, true, 1],
      ["HYDRANT", "placement_type", "Penempatan", "SELECT", null, JSON.stringify(["INDOOR", "OUTDOOR"]), true, 1],
      ["HYDRANT", "design_pressure_bar", "Tekanan Desain", "NUMBER", "bar", null, false, 2],
      ["HYDRANT", "hose_length_m", "Panjang Selang", "NUMBER", "m", null, false, 3],
      ["EYEWASH", "water_source", "Sumber Air", "SELECT", null, JSON.stringify(["PLUMBING", "PORTABLE_TANK"]), true, 1],
      ["EYEWASH", "supply_capacity_l", "Kapasitas Sumber Air", "NUMBER", "L", null, false, 2],
      ["TANDU", "stretcher_type", "Tipe Tandu", "SELECT", null, JSON.stringify(["LIPAT", "BASKET", "SCOOP"]), true, 1],
      ["TANDU", "safe_working_load_kg", "Kapasitas Beban Aman", "NUMBER", "kg", null, false, 2],
    ];
    for (const [catCode, key, label, inputType, unit, opts, req, sort] of catAttrs) {
      await client.query(
        `INSERT INTO category_attribute_definitions
           (category_id, attr_key, attr_label, input_type, unit, select_options, is_required, sort_order)
         VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8)
         ON CONFLICT (category_id, attr_key) DO UPDATE
           SET attr_label = EXCLUDED.attr_label,
               input_type = EXCLUDED.input_type,
               unit = EXCLUDED.unit,
               select_options = EXCLUDED.select_options,
               is_required = EXCLUDED.is_required`,
        [catByCode[catCode], key, label, inputType, unit, opts, req, sort]
      );
    }

    // 6b. Default Checklist Templates per Category
    const checklistTemplates = [
      ["APAR", "APAR_ACCESS", "Akses, Titik Pasang & Rambu", "Unit berada di titik yang ditetapkan, tidak terhalang, rambu terlihat dan bracket kokoh.", 1],
      ["APAR", "APAR_BODY", "Integritas Tabung & Bracket", "Tabung, handle dan bracket terpasang aman, tanpa penyok berat, korosi atau kerusakan; label petunjuk terbaca.", 2],
      ["APAR", "APAR_PRESSURE", "Tekanan atau Bobot Isi", "Gauge berada pada rentang operasi; untuk CO2, timbang sesuai batas pabrikan dan catat hasilnya.", 3],
      ["APAR", "APAR_PIN", "Pin Pengaman & Segel", "Pin pengaman terpasang, segel utuh dan tuas tidak rusak.", 4],
      ["APAR", "APAR_HOSE", "Selang, Nozzle & Horn", "Selang dan nozzle atau horn terpasang, tidak retak, tersumbat atau berubah bentuk.", 5],
      ["APAR", "APAR_LEAK", "Kebocoran Media atau Propelan", "Tidak ada kebocoran, residu abnormal atau kerusakan pada valve dan sambungan.", 6],
      ["APAR", "APAR_SERVICE", "Jadwal Servis / Refill", "Tanggal inspeksi dan servis berikutnya pada label belum lewat serta jadwalnya tercatat.", 7],
      ["APAR", "APAR_TAG", "Identitas & Catatan Inspeksi", "Kode unit, tanggal dan pemeriksa pada tag terbaca serta cocok dengan catatan inspeksi periode ini.", 8],
      ["EYEWASH", "EW_ACCESS", "Akses, Titik Pasang & Rambu", "Eyewash mudah dijangkau, jalur bebas hambatan dan rambu terlihat dari area kerja.", 1],
      ["EYEWASH", "EW_FIXTURE", "Bowl, Nozzle & Struktur", "Bowl, nozzle dan fixture terpasang kuat, bersih, utuh dan bebas korosi atau kontaminasi.", 2],
      ["EYEWASH", "EW_CAP", "Penutup Debu Nozzle", "Penutup bersih, terpasang dan dapat terlepas saat aktivasi tanpa menyumbat pola semprotan.", 3],
      ["EYEWASH", "EW_FLOW", "Aktivasi & Aliran Kedua Nozzle", "Aktivasi berjalan tanpa hambatan; kedua nozzle mengalir stabil dan air tampak jernih.", 4],
      ["EYEWASH", "EW_SUPPLY", "Sumber Air & Katup Suplai", "Katup suplai terbuka dan sumber air mencukupi; untuk unit portable, isi dan masa pakai larutan sesuai petunjuk pabrikan.", 5],
      ["EYEWASH", "EW_DRAIN", "Drainase & Kebersihan Area", "Drain berfungsi, tidak ada genangan atau tumpahan yang tidak terkendali dan area tetap higienis setelah uji aktivasi.", 6],
      ["EYEWASH", "EW_TAG", "Identitas & Catatan Pemeliharaan", "Kode unit, tanggal dan pemeriksa tercatat; jadwal aktivasi/pemeliharaan berkala dapat ditelusuri.", 7],
      ["HYDRANT", "HY_ACCESS", "Akses, Jarak Bebas & Rambu", "Hydrant dan jalur pendekatan bebas hambatan; rambu serta nomor unit terlihat.", 1],
      ["HYDRANT", "HY_PRESSURE", "Tekanan & Kesiapan Aliran", "Bacaan gauge berada dalam rentang desain; hasil uji aliran/tekanan terakhir dicatat. Uji operasi mengikuti prosedur oleh petugas berwenang.", 2],
      ["HYDRANT", "HY_VALVE", "Valve, Handwheel & Kebocoran", "Posisi valve sesuai kondisi siap pakai; handwheel utuh dan tidak tampak kebocoran atau korosi pada sambungan.", 3],
      ["HYDRANT", "HY_HOSE", "Selang Hydrant", "Selang tersedia, kering dan tanpa retak, aus, kebocoran atau kerusakan yang menghambat penggelaran.", 4],
      ["HYDRANT", "HY_COUPLING", "Coupling, Thread & Gasket", "Coupling lengkap, ulir tidak rusak dan gasket tersedia serta sesuai dengan pasangan sambungan.", 5],
      ["HYDRANT", "HY_NOZZLE", "Nozzle & Pengatur Semprotan", "Nozzle tersedia, bersih dan tidak tersumbat; pengatur semprotan bergerak sesuai petunjuk pabrikan.", 6],
      ["HYDRANT", "HY_CABINET", "Box, Pintu & Kelengkapan", "Box/pilar kokoh, pintu dapat dibuka dan seluruh kelengkapan serta label inspeksi tersedia.", 7],
      ["HYDRANT", "HY_DRAIN", "Drainase & Pengendalian Limpasan", "Drain tidak tersumbat; area tidak tergenang dan limpasan dari uji berkala diarahkan tanpa mencemari area kerja.", 8],
      ["HYDRANT", "HY_TAG", "Identitas & Rekaman Uji", "Kode unit, tanggal, pemeriksa serta rekaman inspeksi dan pengujian dapat ditelusuri.", 9],
      ["TANDU", "TD_ACCESS", "Penyimpanan & Akses", "Tandu berada pada tempat yang ditandai, mudah diambil dan jalur evakuasi tidak terhalang.", 1],
      ["TANDU", "TD_FRAME", "Rangka, Handle & Sambungan", "Rangka, handle dan sambungan kuat; tidak bengkok, retak, korosi berat atau memiliki sisi tajam.", 2],
      ["TANDU", "TD_HINGE", "Engsel & Mekanisme Lipat", "Engsel bergerak baik tanpa kelonggaran berlebih; mekanisme lipat tidak macet.", 3],
      ["TANDU", "TD_LOCKS", "Pengunci & Pin Pengaman", "Pengunci, pin dan latch mengunci penuh serta tetap terkunci saat diberi beban uji sesuai prosedur.", 4],
      ["TANDU", "TD_BELT", "Strap, Buckle & Pengikat", "Strap dan buckle lengkap, terkunci, tidak aus, sobek atau berubah bentuk.", 5],
      ["TANDU", "TD_SURFACE", "Matras / Canvas", "Matras atau canvas terpasang, tidak sobek dan tidak memiliki kerusakan yang mengganggu penopangan.", 6],
      ["TANDU", "TD_HYGIENE", "Kebersihan & Higiene", "Permukaan bersih, kering dan telah dibersihkan/disinfeksi sesuai prosedur setelah digunakan; tidak ada kontaminasi.", 7],
      ["TANDU", "TD_TAG", "Identitas & Catatan Inspeksi", "Kode unit, tanggal dan pemeriksa pada tag tercatat serta cocok dengan rekaman inspeksi.", 8],
    ];
    for (const [catCode, itemCode, label, desc, sort] of checklistTemplates) {
      await client.query(
        `INSERT INTO inspection_checklist_templates
           (category_id, item_code, item_label, description, sort_order)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (category_id, item_code) DO UPDATE
           SET item_label = EXCLUDED.item_label,
               description = EXCLUDED.description,
             sort_order = EXCLUDED.sort_order,
             is_active = true`,
        [catByCode[catCode], itemCode, label, desc, sort]
      );
    }

    // 7. Sample Devices
    const sampleDevices = [
      {
        code: "AP-01",
        cat: "APAR",
        type: "Dry Chemical",
        brand: "Yamato",
        homeLoc: "LOC-PRD-L1A",
        currLoc: "LOC-PRD-L1A",
        currDept: "PRD",
        status: "ACTIVE",
        spare: false,
        attrs: { weight_kg: 6 },
        expiredAt: "2027-06-30",
      },
      {
        code: "AP-02",
        cat: "APAR",
        type: "CO2",
        brand: "Servvo",
        homeLoc: "LOC-PRD-L2B",
        currLoc: "LOC-PRD-L2B",
        currDept: "PRD",
        status: "ACTIVE",
        spare: false,
        attrs: { weight_kg: 5 },
        expiredAt: "2026-12-20",
      },
      {
        code: "AP-CAD-01",
        cat: "APAR",
        type: "Dry Chemical",
        brand: "Yamato",
        homeLoc: "LOC-SHE-GUDANG",
        currLoc: "LOC-SHE-GUDANG",
        currDept: "SHE",
        status: "SPARE",
        spare: true,
        attrs: { weight_kg: 6 },
        expiredAt: "2028-01-15",
      },
      {
        code: "AP-CAD-02",
        cat: "APAR",
        type: "CO2",
        brand: "Servvo",
        homeLoc: "LOC-SHE-GUDANG",
        currLoc: "LOC-SHE-GUDANG",
        currDept: "SHE",
        status: "SPARE",
        spare: true,
        attrs: { weight_kg: 5 },
        expiredAt: "2028-03-10",
      },
      {
        code: "HY-01",
        cat: "HYDRANT",
        type: "Pillar Hydrant",
        brand: "Ozeki",
        homeLoc: "LOC-WHS-DOCK",
        currLoc: "LOC-WHS-DOCK",
        currDept: "WHS",
        status: "ACTIVE",
        spare: false,
        attrs: { placement_type: "OUTDOOR" },
        expiredAt: null,
      },
      {
        code: "HY-02",
        cat: "HYDRANT",
        type: "Hydrant Box",
        brand: "Ozeki",
        homeLoc: "LOC-PRD-L1A",
        currLoc: "LOC-PRD-L1A",
        currDept: "PRD",
        status: "ACTIVE",
        spare: false,
        attrs: { placement_type: "INDOOR" },
        expiredAt: null,
      },
      {
        code: "EW-01",
        cat: "EYEWASH",
        type: "Standing",
        brand: "Haws",
        homeLoc: "LOC-ENG-WORKSHOP",
        currLoc: "LOC-ENG-WORKSHOP",
        currDept: "ENG",
        status: "ACTIVE",
        spare: false,
        attrs: { water_source: "PLUMBING" },
        expiredAt: null,
      },
      {
        code: "TD-01",
        cat: "TANDU",
        type: "Tandu Lipat Aluminium",
        brand: "Gea",
        homeLoc: "LOC-PRD-L1A",
        currLoc: "LOC-PRD-L1A",
        currDept: "PRD",
        status: "ACTIVE",
        spare: false,
        attrs: { stretcher_type: "LIPAT" },
        expiredAt: null,
      },
    ];

    for (const d of sampleDevices) {
      const res = await client.query(
        `INSERT INTO devices (
           device_code, category_id, department_id, device_type, brand,
           home_location_id, current_location_id, current_department_id,
           status, is_spare_pool, attributes, expired_at, created_by
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb, $12, $13)
         ON CONFLICT (device_code) DO NOTHING
         RETURNING id`,
        [
          d.code,
          catByCode[d.cat],
          deptByCode[d.currDept],
          d.type,
          d.brand,
          locByCode[d.homeLoc],
          locByCode[d.currLoc],
          deptByCode[d.currDept],
          d.status,
          d.spare,
          JSON.stringify(d.attrs),
          d.expiredAt,
          superuserId,
        ]
      );

      if (res.rowCount > 0) {
        await client.query(
          `INSERT INTO device_movements (
             device_id, movement_type, from_location_id, to_location_id, reason, moved_by
           )
           VALUES ($1, 'INITIAL_PLACEMENT', NULL, $2, $3, $4)`,
          [res.rows[0].id, locByCode[d.currLoc], "Registrasi awal unit", superuserId]
        );
      }
    }

    await client.query("COMMIT");
    console.log("Database schema and initial seed completed.");
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("Database setup failed:", err);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

main();
