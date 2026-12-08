"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { PermissionCode, SessionUser } from "@/types";

interface NavItem {
  href: string;
  label: string;
  requiredPermission?: PermissionCode;
  anyPermissions?: PermissionCode[];
  matchPrefix?: string;
}

const NAV_ITEMS: NavItem[] = [
  {
    href: "/",
    label: "Dashboard",
    requiredPermission: "dashboard.view",
  },
  {
    href: "/devices",
    label: "Master Safety Device",
    requiredPermission: "device.view",
    matchPrefix: "/devices",
  },
  {
    href: "/movements",
    label: "Pergerakan & Pergantian",
    requiredPermission: "movement.view",
    matchPrefix: "/movements",
  },
  {
    href: "/inspections",
    label: "Pengecekan (Inspection)",
    requiredPermission: "inspection.view",
    matchPrefix: "/inspections",
  },
  {
    href: "/reports",
    label: "Laporan Monitoring",
    requiredPermission: "report.view",
    matchPrefix: "/reports",
  },
  {
    href: "/admin",
    label: "SuperUser Control Panel",
    anyPermissions: [
      "admin.users",
      "admin.roles_permissions",
      "admin.master_data",
    ],
    matchPrefix: "/admin",
  },
];

function NavIcon({ href }: { href: string }) {
  const path = href.startsWith("/devices")
    ? "M4.5 7.5 12 3.8l7.5 3.7v9L12 20.2l-7.5-3.7v-9ZM12 20V12m7.5-4.5L12 12 4.5 7.5"
    : href.startsWith("/inspections")
    ? "M8 4.5h8M8 3h8v3H8zM6 4.5H4.5v16h15v-16H18M8 12l2.2 2.2L16 8.5"
    : href.startsWith("/movements")
    ? "M5 7h13m0 0-3-3m3 3-3 3M19 17H6m0 0 3 3m-3-3 3-3"
    : href.startsWith("/reports")
    ? "M4.5 19.5h15M6.5 16v-4m5 4V7m5 9v-6"
    : href.startsWith("/admin")
    ? "M12 3.5 14 5l2.5-.2.5 2.5 2 1.5-1 2.3 1 2.3-2 1.5-.5 2.5L14 17l-2 1.5L10 17l-2.5.2-.5-2.5-2-1.5 1-2.3-1-2.3 2-1.5.5-2.5L10 5l2-1.5ZM9.5 11.5a2.5 2.5 0 1 0 5 0 2.5 2.5 0 0 0-5 0Z"
    : "M4.5 4.5h6v6h-6zM13.5 4.5h6v6h-6zM4.5 13.5h6v6h-6zM13.5 13.5h6v6h-6z";

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      className="h-4 w-4 shrink-0"
    >
      <path
        d={path}
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function SidebarNav({
  user,
  isExpanded,
  isMobileDrawerOpen,
  isMobileViewport,
  onToggle,
  onNavigate,
}: {
  user: SessionUser;
  isExpanded: boolean;
  isMobileDrawerOpen: boolean;
  isMobileViewport: boolean;
  onToggle: () => void;
  onNavigate: () => void;
}) {
  const pathname = usePathname();
  const router = useRouter();

  const visibleItems = NAV_ITEMS.filter((item) => {
    if (user.isSuperUser) return true;
    if (item.requiredPermission) {
      return user.permissions.includes(item.requiredPermission);
    }
    if (item.anyPermissions) {
      return item.anyPermissions.some((p) => user.permissions.includes(p));
    }
    return true;
  });

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <aside
      id="app-sidebar"
      aria-hidden={isMobileViewport && !isMobileDrawerOpen}
      inert={isMobileViewport && !isMobileDrawerOpen}
      className={`print-hidden fixed inset-y-0 left-0 z-50 flex h-dvh w-64 shrink-0 flex-col overflow-y-auto border-r border-slate-800 bg-[#1f2c38] text-slate-100 transition-[transform,width] duration-200 ease-in-out ${
        isMobileDrawerOpen ? "translate-x-0" : "-translate-x-full"
      } lg:sticky lg:top-0 lg:bottom-auto lg:z-20 lg:translate-x-0 ${
        isExpanded ? "lg:w-52" : "lg:w-16"
      }`}
    >
      <div
        className={`flex min-h-16 items-center border-b border-slate-700/70 ${
          isExpanded
            ? "justify-between gap-2 px-4 py-4"
            : "justify-between gap-2 px-4 py-4 lg:justify-center lg:px-2"
        }`}
      >
        <div
          className={`flex min-w-0 items-center gap-2.5 ${
            isExpanded ? "" : "lg:hidden"
          }`}
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-teal-700 text-white">
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              className="h-5 w-5"
            >
              <path
                d="M12 3 19 6v5.2c0 4.5-2.8 7.8-7 9.8-4.2-2-7-5.3-7-9.8V6l7-3Z"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
              <path
                d="M12 8v7m-2.5-3.5h5"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </svg>
          </div>
          <div className="min-w-0 text-xs font-bold text-white">SHE System</div>
        </div>

        <button
          type="button"
          aria-controls="app-sidebar"
          aria-expanded={isMobileViewport ? isMobileDrawerOpen : isExpanded}
          aria-label={
            isMobileViewport
              ? "Tutup navigasi"
              : isExpanded
              ? "Ciutkan navigasi"
              : "Perluas navigasi"
          }
          title={
            isMobileViewport
              ? "Tutup navigasi"
              : isExpanded
              ? "Ciutkan navigasi"
              : "Perluas navigasi"
          }
          onClick={onToggle}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-slate-200 hover:bg-slate-800/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
        >
          <SidebarToggleIcon
            isMobile={isMobileViewport}
            isExpanded={isExpanded}
          />
        </button>
      </div>

      <div
        className={`px-4 pt-5 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400 ${
          isExpanded ? "" : "lg:hidden"
        }`}
      >
        Operasional SHE
      </div>

      <nav
        aria-label="Navigasi utama"
        className={`flex-1 space-y-1 px-3 py-3 ${
          isExpanded ? "" : "lg:px-2"
        }`}
      >
        {visibleItems.map((item) => {
          const isActive =
            item.href === "/"
              ? pathname === "/"
              : pathname.startsWith(item.matchPrefix || item.href);

          return (
            <Link
              key={item.href}
              href={item.href}
              aria-label={isExpanded ? undefined : item.label}
              title={isExpanded ? undefined : item.label}
              onClick={onNavigate}
              className={`flex items-center gap-2.5 rounded px-2.5 py-2.5 text-xs font-semibold transition-colors ${
                isExpanded ? "" : "lg:justify-center lg:px-0"
              } ${
                isActive
                  ? "bg-teal-800/80 text-teal-100"
                  : "text-slate-300 hover:bg-slate-800/70 hover:text-white"
              }`}
            >
              <NavIcon href={item.href} />
              <span className={`min-w-0 ${isExpanded ? "" : "lg:hidden"}`}>
                {item.label}
              </span>
            </Link>
          );
        })}
      </nav>

      <div
        className={`mt-auto space-y-3 border-t border-slate-700/70 bg-slate-950/20 p-3 ${
          isExpanded ? "" : "lg:hidden"
        }`}
      >
        <div className="rounded-md bg-slate-800/80 px-3 py-2.5">
          <div className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
            Site Aktif
          </div>
          <div className="mt-0.5 truncate text-xs font-semibold text-slate-100">
            Pabrik Cikarang
          </div>
        </div>
        <div className="flex min-w-0 items-center justify-between gap-2 px-1">
          <div className="min-w-0">
            <div className="truncate text-[11px] font-semibold text-white">
              {user.fullName}
            </div>
            <div className="truncate text-[10px] text-slate-400">
              {user.departmentName || user.roleName}
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            aria-label="Keluar dari sistem"
            className="shrink-0 rounded px-2 py-1.5 text-[10px] font-semibold text-slate-300 hover:bg-slate-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
          >
            Keluar
          </button>
        </div>
      </div>
      {!isExpanded && (
        <div className="mt-auto hidden flex-col items-center gap-3 border-t border-slate-700/70 bg-slate-950/20 py-3 lg:flex">
          <span
            title="Pabrik Cikarang"
            className="flex h-9 w-9 items-center justify-center rounded-md bg-slate-800 text-slate-300"
          >
            <SiteIcon />
          </span>
          <button
            type="button"
            onClick={handleLogout}
            aria-label="Keluar dari sistem"
            title="Keluar dari sistem"
            className="flex h-9 w-9 items-center justify-center rounded-md text-slate-300 hover:bg-slate-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
          >
            <LogoutIcon />
          </button>
        </div>
      )}
    </aside>
  );
}

function SidebarToggleIcon({
  isMobile,
  isExpanded,
}: {
  isMobile: boolean;
  isExpanded: boolean;
}) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      className="h-4 w-4"
    >
      {isMobile ? (
        <path
          d="m6 6 12 12M18 6 6 18"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      ) : (
        <>
          <rect
            x="3.5"
            y="4.5"
            width="17"
            height="15"
            rx="1.5"
            stroke="currentColor"
            strokeWidth="1.5"
          />
          <path
            d="M9 4.5v15"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <path
            d={isExpanded ? "m15 9-2.5 3 2.5 3" : "m13 9 2.5 3-2.5 3"}
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      )}
    </svg>
  );
}

function SiteIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      className="h-4 w-4"
    >
      <path
        d="M4 20V8l8-4 8 4v12M8 20v-6h8v6M8 9h.01M12 9h.01M16 9h.01"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function LogoutIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      className="h-4 w-4"
    >
      <path
        d="M10 5H5v14h5m5-4 4-3-4-3m4 3H9"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
