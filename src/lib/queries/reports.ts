import { query } from "@/lib/db";

export interface MonitoringFilters {
  period: string;
  departmentId?: number;
  categoryId?: number;
}

export interface MonitoringCategory {
  code: string;
  name: string;
  total: number;
  indoor: number;
  outdoor: number;
}

export interface MonitoringLocation {
  departmentId: number;
  departmentName: string;
  locationId: number;
  locationName: string;
  total: number;
  findings: number;
  pending: number;
  expired: number;
  temporaryReplacement: number;
  aparFree: number;
}

export interface MonitoringReportData {
  summary: {
    total: number;
    needsAttention: number;
    critical: number;
    awaitingSheDoubleCheck: number;
    expired: number;
    temporaryReplacement: number;
    aparFree: number;
  };
  categories: MonitoringCategory[];
  locations: MonitoringLocation[];
  departments: Array<{ id: number; name: string }>;
  categoryOptions: Array<{ id: number; code: string; name: string }>;
}

export interface ProductionPicDashboardData {
  totalDevices: number;
  inspectedDevices: number;
  uninspectedDevices: number;
}

interface MonitoringReportRow {
  report: MonitoringReportData;
}

export async function getProductionPicDashboard(
  departmentIds: number[],
  period: string
): Promise<ProductionPicDashboardData> {
  const result = await query<ProductionPicDashboardData>(
    `SELECT
       COUNT(*)::int AS "totalDevices",
       COUNT(*) FILTER (
         WHERE EXISTS (
           SELECT 1
           FROM inspections i
           WHERE i.device_id = d.id
             AND i.inspection_period = $2
             AND i.status <> 'REJECTED'
         )
       )::int AS "inspectedDevices",
       COUNT(*) FILTER (
         WHERE NOT EXISTS (
           SELECT 1
           FROM inspections i
           WHERE i.device_id = d.id
             AND i.inspection_period = $2
             AND i.status <> 'REJECTED'
         )
       )::int AS "uninspectedDevices"
     FROM devices d
     WHERE d.current_department_id = ANY($1::int[])
       AND d.status <> 'SCRAPPED'`,
    [departmentIds, period]
  );
  return result.rows[0];
}

export function parseMonitoringFilters(params: {
  period?: string;
  departmentId?: string;
  categoryId?: string;
}): MonitoringFilters {
  const now = new Date();
  const defaultPeriod = `${now.getFullYear()}-${String(
    now.getMonth() + 1
  ).padStart(2, "0")}`;
  const period =
    params.period && /^\d{4}-(0[1-9]|1[0-2])$/.test(params.period)
      ? params.period
      : defaultPeriod;
  const departmentId = Number(params.departmentId);
  const categoryId = Number(params.categoryId);

  return {
    period,
    ...(Number.isInteger(departmentId) && departmentId > 0
      ? { departmentId }
      : {}),
    ...(Number.isInteger(categoryId) && categoryId > 0 ? { categoryId } : {}),
  };
}

export async function getMonitoringReport(
  filters: MonitoringFilters,
  departmentIds?: number[]
): Promise<MonitoringReportData> {
  const result = await query<MonitoringReportRow>(
    `WITH filtered_devices AS (
       SELECT
         d.id,
         d.category_id,
         c.code AS category_code,
         c.name AS category_name,
         d.attributes,
         d.status,
         d.expired_at,
         d.replacing_device_id,
         d.current_department_id AS department_id,
         dep.name AS department_name,
         d.current_location_id AS location_id,
         loc.name AS location_name
       FROM devices d
       JOIN device_categories c ON c.id = d.category_id
       JOIN departments dep ON dep.id = d.current_department_id
       JOIN locations loc ON loc.id = d.current_location_id
       WHERE ($2::int IS NULL OR d.current_department_id = $2)
         AND ($3::int IS NULL OR d.category_id = $3)
         AND ($4::int[] IS NULL OR d.current_department_id = ANY($4::int[]))
     ),
     latest_inspections AS (
       SELECT DISTINCT ON (i.device_id)
         i.id,
         i.device_id,
         i.status,
         i.overall_condition
       FROM inspections i
       JOIN filtered_devices d ON d.id = i.device_id
       WHERE i.inspection_period = $1
         AND i.status <> 'REJECTED'
       ORDER BY i.device_id, i.inspected_at DESC, i.id DESC
     ),
     inspection_summary AS (
       SELECT
         i.device_id,
         i.status,
         i.overall_condition,
         COALESCE(BOOL_OR(ii.result = 'NOT_OK'), false) AS has_not_ok
       FROM latest_inspections i
       LEFT JOIN inspection_items ii ON ii.inspection_id = i.id
       GROUP BY i.device_id, i.status, i.overall_condition
     ),
     category_totals AS (
       SELECT
         c.code,
         c.name,
         COUNT(d.id)::int AS total,
         COUNT(d.id) FILTER (
           WHERE c.code = 'HYDRANT'
             AND UPPER(COALESCE(d.attributes ->> 'placement_type', '')) = 'INDOOR'
         )::int AS indoor,
         COUNT(d.id) FILTER (
           WHERE c.code = 'HYDRANT'
             AND UPPER(COALESCE(d.attributes ->> 'placement_type', '')) = 'OUTDOOR'
         )::int AS outdoor
       FROM device_categories c
       LEFT JOIN filtered_devices d ON d.category_id = c.id
       WHERE c.is_active = true
       GROUP BY c.id, c.code, c.name
     ),
     location_totals AS (
       SELECT
         d.department_id,
         d.department_name,
         d.location_id,
         d.location_name,
         COUNT(*)::int AS total,
         COUNT(*) FILTER (
           WHERE i.overall_condition IN ('NEEDS_ATTENTION', 'CRITICAL')
              OR i.has_not_ok
         )::int AS findings,
         COUNT(*) FILTER (WHERE i.status = 'PENDING_SHE_VERIFICATION')::int AS pending,
         COUNT(*) FILTER (
           WHERE d.status = 'EXPIRED' OR d.expired_at <= CURRENT_DATE
         )::int AS expired,
         COUNT(*) FILTER (WHERE d.replacing_device_id IS NOT NULL)::int
           AS temporary_replacement,
         COUNT(*) FILTER (
           WHERE d.category_code = 'APAR' AND d.status = 'SPARE'
         )::int AS apar_free
       FROM filtered_devices d
       LEFT JOIN inspection_summary i ON i.device_id = d.id
       GROUP BY d.department_id, d.department_name, d.location_id, d.location_name
     )
     SELECT jsonb_build_object(
       'summary', jsonb_build_object(
         'total', (SELECT COUNT(*)::int FROM filtered_devices),
         'needsAttention', (
           SELECT COUNT(*)::int FROM inspection_summary
           WHERE overall_condition = 'NEEDS_ATTENTION' OR has_not_ok
         ),
         'critical', (
           SELECT COUNT(*)::int FROM inspection_summary
           WHERE overall_condition = 'CRITICAL'
         ),
         'awaitingSheDoubleCheck', (
           SELECT COUNT(*)::int FROM inspection_summary
           WHERE status = 'PENDING_SHE_VERIFICATION'
         ),
         'expired', (
           SELECT COUNT(*)::int FROM filtered_devices
           WHERE status = 'EXPIRED' OR expired_at <= CURRENT_DATE
         ),
         'temporaryReplacement', (
           SELECT COUNT(*)::int FROM filtered_devices
           WHERE replacing_device_id IS NOT NULL
         ),
         'aparFree', (
           SELECT COUNT(*)::int FROM filtered_devices
           WHERE category_code = 'APAR' AND status = 'SPARE'
         )
       ),
       'categories', COALESCE(
         (SELECT jsonb_agg(jsonb_build_object(
           'code', code, 'name', name, 'total', total,
           'indoor', indoor, 'outdoor', outdoor
         ) ORDER BY name) FROM category_totals),
         '[]'::jsonb
       ),
       'locations', COALESCE(
         (SELECT jsonb_agg(jsonb_build_object(
           'departmentId', department_id,
           'departmentName', department_name,
           'locationId', location_id,
           'locationName', location_name,
           'total', total,
           'findings', findings,
           'pending', pending,
           'expired', expired,
           'temporaryReplacement', temporary_replacement,
           'aparFree', apar_free
         ) ORDER BY department_name, location_name) FROM location_totals),
         '[]'::jsonb
       ),
       'departments', COALESCE(
         (SELECT jsonb_agg(jsonb_build_object('id', id, 'name', name) ORDER BY name)
          FROM departments
          WHERE is_active = true
            AND ($4::int[] IS NULL OR id = ANY($4::int[]))),
         '[]'::jsonb
       ),
       'categoryOptions', COALESCE(
         (SELECT jsonb_agg(jsonb_build_object('id', id, 'code', code, 'name', name) ORDER BY name)
          FROM device_categories WHERE is_active = true),
         '[]'::jsonb
       )
     ) AS report`,
    [
      filters.period,
      filters.departmentId ?? null,
      filters.categoryId ?? null,
      departmentIds ?? null,
    ]
  );

  return result.rows[0].report;
}
