import { query } from "@/lib/db";
import type {
  ChecklistResult,
  ChecklistTemplateItem,
  InspectionDetailItem,
  InspectionItemDetail,
  InspectionListItem,
  InspectionStatus,
  OverallCondition,
} from "@/types";

export interface InspectionFilterParams {
  period?: string;
  status?: InspectionStatus | "";
  categoryId?: number;
  departmentId?: number;
  departmentIds?: number[];
  deviceId?: number;
  q?: string;
  limit?: number;
}

interface InspectionDbRow {
  id: number;
  device_id: number;
  device_code: string;
  device_type: string;
  category_id: number;
  category_code: string;
  category_name: string;
  location_name: string;
  department_id: number;
  department_code: string;
  department_name: string;
  inspection_period: string;
  requires_double_check: boolean;
  status: InspectionStatus;
  overall_condition: OverallCondition;
  inspector_id: number;
  inspector_name: string;
  inspected_at: string;
  inspector_notes: string | null;
  she_verifier_id: number | null;
  she_verifier_name: string | null;
  she_verified_at: string | null;
  she_decision: "APPROVED" | "REJECTED" | null;
  she_notes: string | null;
}

function mapInspectionRow(r: InspectionDbRow): InspectionListItem {
  return {
    id: r.id,
    deviceId: r.device_id,
    deviceCode: r.device_code,
    deviceType: r.device_type,
    categoryId: r.category_id,
    categoryCode: r.category_code,
    categoryName: r.category_name,
    locationName: r.location_name,
    departmentId: r.department_id,
    departmentCode: r.department_code,
    departmentName: r.department_name,
    inspectionPeriod: r.inspection_period,
    requiresDoubleCheck: r.requires_double_check,
    status: r.status,
    overallCondition: r.overall_condition,
    inspectorId: r.inspector_id,
    inspectorName: r.inspector_name,
    inspectedAt: r.inspected_at,
    inspectorNotes: r.inspector_notes,
    sheVerifierId: r.she_verifier_id,
    sheVerifierName: r.she_verifier_name,
    sheVerifiedAt: r.she_verified_at,
    sheDecision: r.she_decision,
    sheNotes: r.she_notes,
  };
}

const INSPECTION_SELECT_SQL = `
  SELECT
    i.id,
    i.device_id,
    d.device_code,
    d.device_type,
    d.category_id,
    c.code AS category_code,
    c.name AS category_name,
    l.name AS location_name,
    i.department_id_snapshot AS department_id,
    dep.code AS department_code,
    dep.name AS department_name,
    i.inspection_period,
    i.requires_double_check,
    i.status,
    i.overall_condition,
    i.inspector_id,
    insp.full_name AS inspector_name,
    i.inspected_at::text AS inspected_at,
    i.inspector_notes,
    i.she_verifier_id,
    ver.full_name AS she_verifier_name,
    i.she_verified_at::text AS she_verified_at,
    i.she_decision,
    i.she_notes
  FROM inspections i
  JOIN devices d ON d.id = i.device_id
  JOIN device_categories c ON c.id = d.category_id
  JOIN locations l ON l.id = i.location_id_snapshot
  JOIN departments dep ON dep.id = i.department_id_snapshot
  JOIN users insp ON insp.id = i.inspector_id
  LEFT JOIN users ver ON ver.id = i.she_verifier_id
`;

export async function listChecklistTemplates(
  categoryId?: number
): Promise<ChecklistTemplateItem[]> {
  const res = await query<{
    id: number;
    category_id: number;
    item_code: string;
    item_label: string;
    description: string | null;
    sort_order: number;
    is_active: boolean;
  }>(
    `SELECT id, category_id, item_code, item_label, description, sort_order, is_active
     FROM inspection_checklist_templates
     WHERE is_active = true
     ${categoryId ? "AND category_id = $1" : ""}
     ORDER BY category_id ASC, sort_order ASC, id ASC`,
    categoryId ? [categoryId] : []
  );

  return res.rows.map((r) => ({
    id: r.id,
    categoryId: r.category_id,
    itemCode: r.item_code,
    itemLabel: r.item_label,
    description: r.description,
    sortOrder: r.sort_order,
    isActive: r.is_active,
  }));
}

export async function listInspections(
  filters: InspectionFilterParams = {}
): Promise<InspectionListItem[]> {
  const conditions: string[] = [];
  const params: unknown[] = [];

  if (filters.period) {
    params.push(filters.period);
    conditions.push(`i.inspection_period = $${params.length}`);
  }

  if (filters.status) {
    params.push(filters.status);
    conditions.push(`i.status = $${params.length}`);
  }

  if (filters.categoryId) {
    params.push(filters.categoryId);
    conditions.push(`d.category_id = $${params.length}`);
  }

  if (filters.departmentId) {
    params.push(filters.departmentId);
    conditions.push(`i.department_id_snapshot = $${params.length}`);
  }

  if (filters.departmentIds !== undefined) {
    params.push(filters.departmentIds);
    conditions.push(
      `i.department_id_snapshot = ANY($${params.length}::int[])`
    );
  }

  if (filters.deviceId) {
    params.push(filters.deviceId);
    conditions.push(`i.device_id = $${params.length}`);
  }

  if (filters.q && filters.q.trim()) {
    params.push(`%${filters.q.trim()}%`);
    const idx = params.length;
    conditions.push(
      `(d.device_code ILIKE $${idx} OR d.device_type ILIKE $${idx} OR l.name ILIKE $${idx})`
    );
  }

  const whereSql =
    conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  const limit = filters.limit ?? 100;
  params.push(limit);

  const res = await query<InspectionDbRow>(
    `${INSPECTION_SELECT_SQL}
     ${whereSql}
     ORDER BY i.inspected_at DESC, i.id DESC
     LIMIT $${params.length}`,
    params
  );

  return res.rows.map(mapInspectionRow);
}

export async function getInspectionById(
  id: number,
  departmentIds?: number[]
): Promise<InspectionDetailItem | null> {
  const params: unknown[] = [id];
  let scopeSql = "";
  if (departmentIds !== undefined) {
    params.push(departmentIds);
    scopeSql = `AND i.department_id_snapshot = ANY($${params.length}::int[])`;
  }

  const res = await query<InspectionDbRow>(
    `${INSPECTION_SELECT_SQL}
     WHERE i.id = $1
     ${scopeSql}`,
    params
  );

  const row = res.rows[0];
  if (!row) return null;

  const itemsRes = await query<{
    id: number;
    template_item_id: number | null;
    item_label_snapshot: string;
    description_snapshot: string | null;
    result: ChecklistResult;
    notes: string | null;
  }>(
    `SELECT id, template_item_id, item_label_snapshot, description_snapshot, result, notes
     FROM inspection_items
     WHERE inspection_id = $1
     ORDER BY id ASC`,
    [id]
  );

  const items: InspectionItemDetail[] = itemsRes.rows.map((it) => ({
    id: it.id,
    templateItemId: it.template_item_id,
    itemLabelSnapshot: it.item_label_snapshot,
    descriptionSnapshot: it.description_snapshot,
    result: it.result,
    notes: it.notes,
  }));

  return {
    ...mapInspectionRow(row),
    items,
  };
}
