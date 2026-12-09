import { query } from "@/lib/db";
import type { DeviceListItem, DeviceStatus, LocationType } from "@/types";

export interface DeviceFilterParams {
  q?: string;
  categoryId?: number;
  departmentId?: number;
  departmentIds?: number[];
  locationId?: number;
  status?: DeviceStatus | "";
  missingInspectionPeriod?: string;
}

interface DeviceDbRow {
  id: number;
  device_code: string;
  category_id: number;
  department_id: number;
  department_code: string;
  department_name: string;
  category_code: string;
  category_name: string;
  requires_double_check: boolean;
  device_type: string;
  brand: string | null;
  home_location_id: number | null;
  home_location_name: string | null;
  current_location_id: number;
  current_location_code: string;
  current_location_name: string;
  current_location_type: LocationType;
  current_department_id: number;
  current_department_code: string;
  current_department_name: string;
  status: DeviceStatus;
  is_spare_pool: boolean;
  replacing_device_id: number | null;
  replacing_device_code: string | null;
  replaced_by_device_id: number | null;
  replaced_by_device_code: string | null;
  attributes: Record<string, string | number | boolean | null>;
  expired_at: string | null;
  last_inspected_at: string | null;
  notes: string | null;
  updated_at: string;
}

function mapDeviceRow(r: DeviceDbRow): DeviceListItem {
  return {
    id: r.id,
    deviceCode: r.device_code,
    categoryId: r.category_id,
    departmentId: r.department_id,
    departmentCode: r.department_code,
    departmentName: r.department_name,
    categoryCode: r.category_code,
    categoryName: r.category_name,
    requiresDoubleCheck: r.requires_double_check,
    deviceType: r.device_type,
    brand: r.brand,
    homeLocationId: r.home_location_id,
    homeLocationName: r.home_location_name,
    currentLocationId: r.current_location_id,
    currentLocationCode: r.current_location_code,
    currentLocationName: r.current_location_name,
    currentLocationType: r.current_location_type,
    currentDepartmentId: r.current_department_id,
    currentDepartmentCode: r.current_department_code,
    currentDepartmentName: r.current_department_name,
    status: r.status,
    isSparePool: r.is_spare_pool,
    replacingDeviceId: r.replacing_device_id,
    replacingDeviceCode: r.replacing_device_code,
    replacedByDeviceId: r.replaced_by_device_id,
    replacedByDeviceCode: r.replaced_by_device_code,
    attributes: r.attributes || {},
    expiredAt: r.expired_at,
    lastInspectedAt: r.last_inspected_at,
    notes: r.notes,
    updatedAt: r.updated_at,
  };
}

const DEVICE_SELECT_SQL = `
  SELECT
    d.id,
    d.device_code,
    d.category_id,
    d.department_id,
    owner_department.code AS department_code,
    owner_department.name AS department_name,
    c.code AS category_code,
    c.name AS category_name,
    c.requires_double_check,
    d.device_type,
    d.brand,
    d.home_location_id,
    COALESCE(NULLIF(d.home_location_text, ''), hl.name) AS home_location_name,
    d.current_location_id,
    cl.code AS current_location_code,
    cl.name AS current_location_name,
    cl.location_type AS current_location_type,
    d.current_department_id,
    cd.code AS current_department_code,
    cd.name AS current_department_name,
    d.status,
    d.is_spare_pool,
    d.replacing_device_id,
    rep.device_code AS replacing_device_code,
    rep_by.id AS replaced_by_device_id,
    rep_by.device_code AS replaced_by_device_code,
    d.attributes,
    TO_CHAR(d.expired_at, 'YYYY-MM-DD') AS expired_at,
    d.last_inspected_at::text AS last_inspected_at,
    d.notes,
    d.updated_at::text AS updated_at
  FROM devices d
  JOIN device_categories c ON c.id = d.category_id
  JOIN departments owner_department ON owner_department.id = d.department_id
  LEFT JOIN locations hl ON hl.id = d.home_location_id
  JOIN locations cl ON cl.id = d.current_location_id
  JOIN departments cd ON cd.id = d.current_department_id
  LEFT JOIN devices rep ON rep.id = d.replacing_device_id
  LEFT JOIN devices rep_by ON rep_by.replacing_device_id = d.id
`;

export async function listDevices(
  filters: DeviceFilterParams = {}
): Promise<DeviceListItem[]> {
  const conditions: string[] = [];
  const params: unknown[] = [];

  if (filters.q && filters.q.trim()) {
    params.push(`%${filters.q.trim()}%`);
    const idx = params.length;
    conditions.push(
      `(d.device_code ILIKE $${idx} OR d.device_type ILIKE $${idx} OR COALESCE(d.brand, '') ILIKE $${idx} OR cl.name ILIKE $${idx})`
    );
  }

  if (filters.categoryId) {
    params.push(filters.categoryId);
    conditions.push(`d.category_id = $${params.length}`);
  }

  if (filters.departmentId) {
    params.push(filters.departmentId);
    conditions.push(`d.current_department_id = $${params.length}`);
  }

  if (filters.departmentIds !== undefined) {
    params.push(filters.departmentIds);
    conditions.push(`d.current_department_id = ANY($${params.length}::int[])`);
  }

  if (filters.locationId) {
    params.push(filters.locationId);
    conditions.push(`d.current_location_id = $${params.length}`);
  }

  if (filters.status) {
    params.push(filters.status);
    conditions.push(`d.status = $${params.length}`);
  }

  if (filters.missingInspectionPeriod) {
    params.push(filters.missingInspectionPeriod);
    conditions.push(
      `NOT EXISTS (
         SELECT 1
         FROM inspections i
         WHERE i.device_id = d.id
           AND i.inspection_period = $${params.length}
           AND i.status <> 'REJECTED'
       )`
    );
    conditions.push("d.status <> 'SCRAPPED'");
  }

  const whereSql =
    conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  const res = await query<DeviceDbRow>(
    `${DEVICE_SELECT_SQL}
     ${whereSql}
     ORDER BY d.device_code ASC`,
    params
  );

  return res.rows.map(mapDeviceRow);
}

export async function getDeviceById(
  id: number,
  departmentIds?: number[]
): Promise<DeviceListItem | null> {
  const params: unknown[] = [id];
  let scopeSql = "";
  if (departmentIds !== undefined) {
    params.push(departmentIds);
    scopeSql = `AND d.current_department_id = ANY($${params.length}::int[])`;
  }

  const res = await query<DeviceDbRow>(
    `${DEVICE_SELECT_SQL}
     WHERE d.id = $1
     ${scopeSql}`,
    params
  );
  if (!res.rows[0]) return null;
  return mapDeviceRow(res.rows[0]);
}
