export type PermissionCode =
  | "dashboard.view"
  | "device.view"
  | "device.create"
  | "device.update"
  | "device.delete"
  | "movement.view"
  | "movement.create"
  | "inspection.view"
  | "inspection.create"
  | "inspection.verify_she"
  | "report.view"
  | "report.export"
  | "admin.users"
  | "admin.roles_permissions"
  | "admin.master_data";

export type DeviceStatus =
  | "ACTIVE"
  | "SPARE"
  | "MAINTENANCE"
  | "EXPIRED"
  | "SCRAPPED";

export type LocationType = "OPERATIONAL" | "STORAGE" | "VENDOR";

export type MovementType =
  | "INITIAL_PLACEMENT"
  | "RELOCATION"
  | "PULL_FOR_MAINTENANCE"
  | "TEMP_REPLACEMENT_IN"
  | "PERMANENT_REPLACEMENT_IN"
  | "RETURN_TO_SERVICE"
  | "RETURN_TO_SPARE"
  | "SCRAP";

export type ReplacementNature = "TEMPORARY" | "PERMANENT";

export type AttributeInputType = "TEXT" | "NUMBER" | "SELECT" | "BOOLEAN" | "DATE";

export type InspectionStatus =
  | "PENDING_SHE_VERIFICATION"
  | "VERIFIED"
  | "REJECTED"
  | "COMPLETED";

export type OverallCondition = "GOOD" | "NEEDS_ATTENTION" | "CRITICAL";

export type ChecklistResult = "OK" | "NOT_OK" | "NA";

export interface ChecklistTemplateItem {
  id: number;
  categoryId: number;
  itemCode: string;
  itemLabel: string;
  description: string | null;
  sortOrder: number;
  isActive: boolean;
}

export interface InspectionItemDetail {
  id: number;
  templateItemId: number | null;
  itemLabelSnapshot: string;
  descriptionSnapshot: string | null;
  result: ChecklistResult;
  notes: string | null;
}

export interface InspectionListItem {
  id: number;
  deviceId: number;
  deviceCode: string;
  deviceType: string;
  categoryId: number;
  categoryCode: string;
  categoryName: string;
  locationName: string;
  departmentId: number;
  departmentCode: string;
  departmentName: string;
  inspectionPeriod: string;
  requiresDoubleCheck: boolean;
  status: InspectionStatus;
  overallCondition: OverallCondition;
  inspectorId: number;
  inspectorName: string;
  inspectedAt: string;
  inspectorNotes: string | null;
  sheVerifierId: number | null;
  sheVerifierName: string | null;
  sheVerifiedAt: string | null;
  sheDecision: "APPROVED" | "REJECTED" | null;
  sheNotes: string | null;
}

export interface InspectionDetailItem extends InspectionListItem {
  items: InspectionItemDetail[];
}

export interface SessionUser {
  id: number;
  username: string;
  fullName: string;
  email: string | null;
  roleId: number;
  roleCode: string;
  roleName: string;
  departmentId: number | null;
  departmentName: string | null;
  departmentIds: number[];
  isSuperUser: boolean;
  permissions: PermissionCode[];
}

export interface CategoryAttributeDefinition {
  id: number;
  categoryId: number;
  attrKey: string;
  attrLabel: string;
  inputType: AttributeInputType;
  unit: string | null;
  selectOptions: string[] | null;
  isRequired: boolean;
  sortOrder: number;
}

export interface DeviceCategoryItem {
  id: number;
  code: string;
  name: string;
  requiresDoubleCheck: boolean;
  inspectionIntervalDays: number;
  isActive: boolean;
  attributes: CategoryAttributeDefinition[];
}

export interface DepartmentItem {
  id: number;
  code: string;
  name: string;
  isActive: boolean;
}

export interface LocationItem {
  id: number;
  departmentId: number;
  departmentCode: string;
  departmentName: string;
  code: string;
  name: string;
  locationType: LocationType;
  isActive: boolean;
}

export interface DeviceListItem {
  id: number;
  deviceCode: string;
  categoryId: number;
  departmentId: number;
  departmentCode: string;
  departmentName: string;
  categoryCode: string;
  categoryName: string;
  requiresDoubleCheck: boolean;
  deviceType: string;
  brand: string | null;
  homeLocationId: number | null;
  homeLocationName: string | null;
  currentLocationId: number;
  currentLocationCode: string;
  currentLocationName: string;
  currentLocationType: LocationType;
  currentDepartmentId: number;
  currentDepartmentCode: string;
  currentDepartmentName: string;
  status: DeviceStatus;
  isSparePool: boolean;
  replacingDeviceId: number | null;
  replacingDeviceCode: string | null;
  replacedByDeviceId: number | null;
  replacedByDeviceCode: string | null;
  attributes: Record<string, string | number | boolean | null>;
  expiredAt: string | null;
  lastInspectedAt: string | null;
  notes: string | null;
  updatedAt: string;
}

export interface DeviceMovementItem {
  id: number;
  movementGroupId: string | null;
  deviceId: number;
  deviceCode: string;
  deviceType: string;
  categoryCode: string;
  movementType: MovementType;
  replacementNature: ReplacementNature | null;
  fromLocationId: number | null;
  fromLocationName: string | null;
  fromDepartmentName: string | null;
  toLocationId: number;
  toLocationName: string;
  toDepartmentName: string;
  relatedDeviceId: number | null;
  relatedDeviceCode: string | null;
  reason: string;
  movedBy: number;
  movedByName: string;
  movedAt: string;
}

export interface PermissionItem {
  id: number;
  code: PermissionCode;
  module: string;
  actionType: string;
  label: string;
  description: string | null;
  sortOrder: number;
}

export interface RoleItem {
  id: number;
  code: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  allowedPermissionIds: number[];
}

export interface UserAdminItem {
  id: number;
  username: string;
  fullName: string;
  email: string | null;
  roleId: number;
  roleCode: string;
  roleName: string;
  departmentId: number | null;
  departmentName: string | null;
  departmentIds: number[];
  departmentNames: string[];
  isActive: boolean;
  overrides: Array<{
    permissionId: number;
    permissionCode: PermissionCode;
    effect: "ALLOW" | "DENY";
  }>;
}
