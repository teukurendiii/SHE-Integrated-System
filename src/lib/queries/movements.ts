import { query } from "@/lib/db";
import type {
  DeviceMovementItem,
  DeviceStatus,
  MovementType,
  ReplacementNature,
} from "@/types";

export interface ActiveReplacementItem {
  spareDeviceId: number;
  spareDeviceCode: string;
  spareDeviceType: string;
  spareHomeLocationName: string | null;
  oldDeviceId: number;
  oldDeviceCode: string;
  oldDeviceType: string;
  oldDeviceStatus: DeviceStatus;
  oldCurrentLocationName: string;
  placedLocationName: string;
  placedDepartmentName: string;
  swappedAt: string;
}

export async function listActiveTempReplacements(
  departmentIds?: number[]
): Promise<ActiveReplacementItem[]> {
  const scopeSql =
    departmentIds === undefined
      ? ""
      : `WHERE spare.current_department_id = ANY($1::int[])
         AND old.current_department_id = ANY($1::int[])`;
  const res = await query<{
    spare_id: number;
    spare_code: string;
    spare_type: string;
    spare_home_loc: string | null;
    old_id: number;
    old_code: string;
    old_type: string;
    old_status: DeviceStatus;
    old_curr_loc: string;
    placed_loc: string;
    placed_dept: string;
    swapped_at: string;
  }>(
    `SELECT
       spare.id AS spare_id,
       spare.device_code AS spare_code,
       spare.device_type AS spare_type,
       shl.name AS spare_home_loc,
       old.id AS old_id,
       old.device_code AS old_code,
       old.device_type AS old_type,
       old.status AS old_status,
       ocl.name AS old_curr_loc,
       pl.name AS placed_loc,
       pd.name AS placed_dept,
       spare.updated_at::text AS swapped_at
     FROM devices spare
     JOIN devices old ON old.id = spare.replacing_device_id
     LEFT JOIN locations shl ON shl.id = spare.home_location_id
     JOIN locations ocl ON ocl.id = old.current_location_id
     JOIN locations pl ON pl.id = spare.current_location_id
     JOIN departments pd ON pd.id = spare.current_department_id
     ${scopeSql}
     ORDER BY spare.updated_at DESC`,
    departmentIds === undefined ? [] : [departmentIds]
  );

  return res.rows.map((r) => ({
    spareDeviceId: r.spare_id,
    spareDeviceCode: r.spare_code,
    spareDeviceType: r.spare_type,
    spareHomeLocationName: r.spare_home_loc,
    oldDeviceId: r.old_id,
    oldDeviceCode: r.old_code,
    oldDeviceType: r.old_type,
    oldDeviceStatus: r.old_status,
    oldCurrentLocationName: r.old_curr_loc,
    placedLocationName: r.placed_loc,
    placedDepartmentName: r.placed_dept,
    swappedAt: r.swapped_at,
  }));
}

export async function listMovements(filters: {
  q?: string;
  deviceId?: number;
  movementType?: string;
  departmentIds?: number[];
  limit?: number;
} = {}): Promise<DeviceMovementItem[]> {
  const conditions: string[] = [];
  const params: unknown[] = [];

  if (filters.deviceId) {
    params.push(filters.deviceId);
    conditions.push(
      `(m.device_id = $${params.length} OR m.related_device_id = $${params.length})`
    );
  }

  if (filters.movementType) {
    params.push(filters.movementType);
    conditions.push(`m.movement_type = $${params.length}`);
  }

  if (filters.q && filters.q.trim()) {
    params.push(`%${filters.q.trim()}%`);
    const idx = params.length;
    conditions.push(
      `(d.device_code ILIKE $${idx} OR COALESCE(rd.device_code, '') ILIKE $${idx} OR m.reason ILIKE $${idx} OR tl.name ILIKE $${idx})`
    );
  }

  if (filters.departmentIds !== undefined) {
    params.push(filters.departmentIds);
    const idx = params.length;
    conditions.push(`d.current_department_id = ANY($${idx}::int[])`);
    conditions.push(
      `(m.related_device_id IS NULL OR rd.current_department_id = ANY($${idx}::int[]))`
    );
  }

  const whereSql =
    conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  const limit = filters.limit ?? 100;
  params.push(limit);

  const res = await query<{
    id: number;
    movement_group_id: string | null;
    device_id: number;
    device_code: string;
    device_type: string;
    category_code: string;
    movement_type: MovementType;
    replacement_nature: ReplacementNature | null;
    from_location_id: number | null;
    from_location_name: string | null;
    from_department_name: string | null;
    to_location_id: number;
    to_location_name: string;
    to_department_name: string;
    related_device_id: number | null;
    related_device_code: string | null;
    reason: string;
    moved_by: number;
    moved_by_name: string;
    moved_at: string;
  }>(
    `SELECT
       m.id,
       m.movement_group_id::text,
       m.device_id,
       d.device_code,
       d.device_type,
       c.code AS category_code,
       m.movement_type,
       m.replacement_nature,
       m.from_location_id,
       fl.name AS from_location_name,
       fd.name AS from_department_name,
       m.to_location_id,
       tl.name AS to_location_name,
       td.name AS to_department_name,
       m.related_device_id,
       rd.device_code AS related_device_code,
       m.reason,
       m.moved_by,
       u.full_name AS moved_by_name,
       m.moved_at::text AS moved_at
     FROM device_movements m
     JOIN devices d ON d.id = m.device_id
     JOIN device_categories c ON c.id = d.category_id
     LEFT JOIN locations fl ON fl.id = m.from_location_id
     LEFT JOIN departments fd ON fd.id = fl.department_id
     JOIN locations tl ON tl.id = m.to_location_id
     JOIN departments td ON td.id = tl.department_id
     LEFT JOIN devices rd ON rd.id = m.related_device_id
     JOIN users u ON u.id = m.moved_by
     ${whereSql}
     ORDER BY m.moved_at DESC, m.id DESC
     LIMIT $${params.length}`,
    params
  );

  return res.rows.map((r) => ({
    id: r.id,
    movementGroupId: r.movement_group_id,
    deviceId: r.device_id,
    deviceCode: r.device_code,
    deviceType: r.device_type,
    categoryCode: r.category_code,
    movementType: r.movement_type,
    replacementNature: r.replacement_nature,
    fromLocationId: r.from_location_id,
    fromLocationName: r.from_location_name,
    fromDepartmentName: r.from_department_name,
    toLocationId: r.to_location_id,
    toLocationName: r.to_location_name,
    toDepartmentName: r.to_department_name,
    relatedDeviceId: r.related_device_id,
    relatedDeviceCode: r.related_device_code,
    reason: r.reason,
    movedBy: r.moved_by,
    movedByName: r.moved_by_name,
    movedAt: r.moved_at,
  }));
}
