"use client";

import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import type { SessionUser } from "@/types";
import { SidebarNav } from "./SidebarNav";

function getHeaderTitle(pathname: string): string {
  if (pathname.startsWith("/devices/") || pathname === "/devices") {
    return pathname === "/devices"
      ? "Inventaris Perangkat"
      : "Tambah / Edit Perangkat Keselamatan";
  }
  if (pathname.startsWith("/inspections")) return "Checklist Inspeksi Perangkat";
  if (pathname.startsWith("/movements")) return "Pergerakan & Pergantian";
  if (pathname.startsWith("/reports")) return "Laporan Monitoring";
  if (pathname.startsWith("/admin")) return "SuperUser Control Panel";
  return "Dashboard";
}

export function AppShell({
  user,
  children,
}: {
  user: SessionUser;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [isSidebarExpanded, setIsSidebarExpanded] = useState(true);
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState(true);

  useEffect(() => {
    const mobileQuery = window.matchMedia("(max-width: 1023px)");
    const syncToViewport = () => {
      setIsMobileViewport(mobileQuery.matches);
      if (!mobileQuery.matches) setIsMobileDrawerOpen(false);
    };

    syncToViewport();
    mobileQuery.addEventListener("change", syncToViewport);
    return () => mobileQuery.removeEventListener("change", syncToViewport);
  }, []);

  function toggleSidebar() {
    if (window.matchMedia("(max-width: 1023px)").matches) {
      setIsMobileDrawerOpen((open) => !open);
    } else {
      setIsSidebarExpanded((expanded) => !expanded);
    }
  }

  return (
    <div className="flex min-h-dvh min-w-0 w-full overflow-x-clip bg-[#f3f5f7] text-slate-900">
      {isMobileDrawerOpen && (
        <button
          type="button"
          aria-label="Tutup navigasi dengan klik di luar"
          onClick={() => setIsMobileDrawerOpen(false)}
          className="print-hidden fixed inset-0 z-40 bg-slate-950/40 lg:hidden"
        />
      )}
      <SidebarNav
        user={user}
        isExpanded={isSidebarExpanded}
        isMobileDrawerOpen={isMobileDrawerOpen}
        isMobileViewport={isMobileViewport}
        onToggle={toggleSidebar}
        onNavigate={() => {
          if (window.matchMedia("(max-width: 1023px)").matches) {
            setIsMobileDrawerOpen(false);
          }
        }}
      />
      <main className="min-w-0 w-0 flex-1 overflow-x-hidden">
        <header className="sticky top-0 z-20 flex h-14 items-center border-b border-slate-200 bg-white px-4 sm:px-6">
          {!isMobileDrawerOpen && (
            <button
              type="button"
              aria-controls="app-sidebar"
              aria-expanded={isMobileDrawerOpen}
              aria-label="Buka navigasi"
              onClick={toggleSidebar}
              className="print-hidden mr-3 flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 lg:hidden"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                className="h-4 w-4"
              >
                <path
                  d="M4 6h16M4 12h16M4 18h16"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
              </svg>
            </button>
          )}
          <h1 className="min-w-0 flex-1 truncate text-[11px] font-semibold text-slate-800 sm:text-sm">
            {getHeaderTitle(pathname)}
          </h1>
          <div className="ml-2 flex shrink-0 items-center gap-1.5 rounded bg-slate-100 px-2 py-1.5 text-[9px] font-semibold text-slate-700 sm:ml-3 sm:gap-2 sm:px-2.5 sm:text-xs">
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              className="h-3.5 w-3.5 text-slate-500"
            >
              <circle
                cx="12"
                cy="8"
                r="3.25"
                stroke="currentColor"
                strokeWidth="1.6"
              />
              <path
                d="M5.5 19c.5-3.1 2.8-4.8 6.5-4.8s6 1.7 6.5 4.8"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
            </svg>
            <span className="max-w-24 truncate sm:max-w-none">
              {user.roleName}
            </span>
          </div>
        </header>
        <div className="mx-auto min-w-0 w-full max-w-7xl overflow-x-hidden px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </div>
      </main>
    </div>
  );
}
