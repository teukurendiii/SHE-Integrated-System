import { randomUUID } from "node:crypto";
import type { PoolClient } from "pg";

export async function findOrCreateOperationalLocation(
  client: PoolClient,
  name: string,
  departmentId: number
): Promise<{ id: number; department_id: number }> {
  const existing = await client.query<{ id: number; department_id: number }>(
    `SELECT id, department_id
     FROM locations
     WHERE is_active = true
       AND LOWER(name) = LOWER($1)
     ORDER BY CASE WHEN department_id = $2 THEN 0 ELSE 1 END, id ASC
     LIMIT 1`,
    [name, departmentId]
  );
  if (existing.rows[0]) return existing.rows[0];

  const inserted = await client.query<{ id: number; department_id: number }>(
    `INSERT INTO locations (department_id, code, name, location_type)
     VALUES ($1, $2, $3, 'OPERATIONAL')
     RETURNING id, department_id`,
    [
      departmentId,
      `AUTO-${randomUUID().replace(/-/g, "").slice(0, 20).toUpperCase()}`,
      name,
    ]
  );
  return inserted.rows[0];
}
