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
