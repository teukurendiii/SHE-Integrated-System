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
