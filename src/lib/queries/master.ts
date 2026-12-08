import { query } from "@/lib/db";
import type {
  AttributeInputType,
  CategoryAttributeDefinition,
  DepartmentItem,
  DeviceCategoryItem,
  LocationItem,
  LocationType,
} from "@/types";

export async function getDepartments(activeOnly = true): Promise<DepartmentItem[]> {
  const res = await query<{
    id: number;
    code: string;
    name: string;
    is_active: boolean;
  }>(
    `SELECT id, code, name, is_active
     FROM departments
     ${activeOnly ? "WHERE is_active = true" : ""}
     ORDER BY name ASC`
  );
  return res.rows.map((r) => ({
    id: r.id,
    code: r.code,
    name: r.name,
    isActive: r.is_active,
  }));
}

export async function getLocations(activeOnly = true): Promise<LocationItem[]> {
  const res = await query<{
    id: number;
    department_id: number;
    department_code: string;
    department_name: string;
    code: string;
    name: string;
    location_type: LocationType;
    is_active: boolean;
  }>(
    `SELECT
       l.id,
       l.department_id,
       d.code AS department_code,
       d.name AS department_name,
       l.code,
       l.name,
       l.location_type,
       l.is_active
     FROM locations l
     JOIN departments d ON d.id = l.department_id
     ${activeOnly ? "WHERE l.is_active = true" : ""}
     ORDER BY d.name ASC, l.name ASC`
  );

  return res.rows.map((r) => ({
    id: r.id,
    departmentId: r.department_id,
    departmentCode: r.department_code,
    departmentName: r.department_name,
    code: r.code,
    name: r.name,
    locationType: r.location_type,
    isActive: r.is_active,
  }));
}

export async function getDeviceCategories(
  activeOnly = true
): Promise<DeviceCategoryItem[]> {
  const catRes = await query<{
    id: number;
    code: string;
    name: string;
    requires_double_check: boolean;
    inspection_interval_days: number;
    is_active: boolean;
  }>(
    `SELECT id, code, name, requires_double_check, inspection_interval_days, is_active
     FROM device_categories
     ${activeOnly ? "WHERE is_active = true" : ""}
     ORDER BY name ASC`
  );

  const attrRes = await query<{
    id: number;
    category_id: number;
    attr_key: string;
    attr_label: string;
    input_type: AttributeInputType;
    unit: string | null;
    select_options: string[] | null;
    is_required: boolean;
    sort_order: number;
  }>(
    `SELECT id, category_id, attr_key, attr_label, input_type, unit, select_options, is_required, sort_order
     FROM category_attribute_definitions
     ORDER BY sort_order ASC, id ASC`
  );

  const attrsByCat = new Map<number, CategoryAttributeDefinition[]>();
  for (const a of attrRes.rows) {
    const list = attrsByCat.get(a.category_id) || [];
    list.push({
      id: a.id,
      categoryId: a.category_id,
      attrKey: a.attr_key,
      attrLabel: a.attr_label,
      inputType: a.input_type,
      unit: a.unit,
      selectOptions: Array.isArray(a.select_options) ? a.select_options : null,
      isRequired: a.is_required,
      sortOrder: a.sort_order,
    });
    attrsByCat.set(a.category_id, list);
  }

  return catRes.rows.map((c) => ({
    id: c.id,
    code: c.code,
    name: c.name,
    requiresDoubleCheck: c.requires_double_check,
    inspectionIntervalDays: c.inspection_interval_days,
    isActive: c.is_active,
    attributes: attrsByCat.get(c.id) || [],
  }));
}
