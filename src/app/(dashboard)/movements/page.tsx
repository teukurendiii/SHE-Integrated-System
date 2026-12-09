import { requirePageUser } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import { getDepartmentScope } from "@/lib/department-scope";
import { listDevices } from "@/lib/queries/devices";
import { getLocations } from "@/lib/queries/master";
import {
  listActiveTempReplacements,
  listMovements,
} from "@/lib/queries/movements";
import { PageHeader } from "@/components/ui/PageHeader";
import { MovementManager } from "@/components/movements/MovementManager";

export default async function MovementsPage() {
  const user = await requirePageUser("movement.view");
  const departmentIds = getDepartmentScope(user);
  const canCreate = hasPermission(user, "movement.create");

  const [devices, locations, movements, activeReplacements] = await Promise.all([
    listDevices({ departmentIds }),
    getLocations(true, departmentIds),
    listMovements({ departmentIds, limit: 100 }),
    listActiveTempReplacements(departmentIds),
  ]);

  return (
    <div>
      <PageHeader
        title="Pergerakan & Pergantian Safety Device"
        description="Catat perpindahan lokasi, penarikan unit expired/perbaikan, penggantian sementara pakai unit cadangan, serta pengembalian ke posisi awal."
      />

      <MovementManager
        devices={devices}
        locations={locations}
        movements={movements}
        activeReplacements={activeReplacements}
        canCreate={canCreate}
      />
    </div>
  );
}
