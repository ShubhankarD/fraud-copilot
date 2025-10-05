"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

// Layout
import PageLayout from "@/components/PageLayout";
import SidebarBody from "@/components/layout/SidebarBody";
import HeaderBar from "@/components/HeaderBar";

// UI pieces
import KpiCards, { KpiCardKey } from "@/components/KpiCards";
import { AlertsFilters } from "@/components/AlertsFilters";
import { AlertsList } from "@/components/AlertsList";
import { Pagination } from "@/components/Pagination";

// Hooks & lib
import { useDebounced } from "@/hooks/useDebounced";
import { useSingleSort } from "@/hooks/useSingleSort";
import { usePagination } from "@/hooks/usePagination";
import { api } from "@/lib/api";
import { me as apiMe, logout as apiLogout } from "@/lib/auth";
import { CaseType, normalizeStatus, normalizeFilter } from "@/lib/cases";

// Match columns in AlertsList
type SortKey = "id" | "merchant" | "priority" | "status" | "sla";
const VALID_SORT_KEYS: readonly SortKey[] = [
  "id",
  "merchant",
  "priority",
  "status",
  "sla",
];

export default function DashboardPage() {
  const router = useRouter();

  // data
  const [cases, setCases] = useState<CaseType[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<{
    id: number;
    email: string;
    roles?: string[];
  } | null>(null);

  // filters & search
  const [search, setSearch] = useState("");
  const searchQ = useDebounced(search, 150);
  const [priorityFilter, setPriorityFilter] = useState<
    "all" | "low" | "medium" | "high"
  >("all");
  const [statusFilter, setStatusFilter] = useState<
    "all" | "open" | "pending_review" | "closed"
  >("all");

  // sorting
  const { sort, toggle } = useSingleSort<SortKey>(VALID_SORT_KEYS);

  // fetch current user
  useEffect(() => {
    (async () => {
      try {
        const me = await apiMe();
        setCurrentUser(me ?? null);
      } catch {
        setCurrentUser(null);
      }
    })();
  }, []);

  // fetch cases
  useEffect(() => {
    (async () => {
      try {
        const res = await api("/cases/my");
        setCases(res ?? []);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  // filtering
  const filtered = useMemo(() => {
    return cases.filter((c) => {
      // priority
      if (
        priorityFilter !== "all" &&
        (c.priority || c.severity || "").toLowerCase() !== priorityFilter
      )
        return false;

      // status
      const desired = normalizeFilter(statusFilter);
      if (desired !== "all" && normalizeStatus(c.status) !== desired)
        return false;

      // search
      if (searchQ.trim()) {
        const q = searchQ.toLowerCase();
        const pri = (c.priority || c.severity || "").toLowerCase();
        const statRaw = (c.status || "").toLowerCase();
        const merchant = (c.customer_name || c.merchant || "").toLowerCase();
        const id = (c.alert_id || "").toLowerCase();
        return (
          id.includes(q) ||
          merchant.includes(q) ||
          pri.includes(q) ||
          statRaw.includes(q)
        );
      }
      return true;
    });
  }, [cases, priorityFilter, statusFilter, searchQ]);

  // sorting
  const sorted = useMemo(() => {
    if (!sort) return filtered;
    const dirMul = sort.dir === "asc" ? 1 : -1;

    return [...filtered].sort((a, b) => {
      switch (sort.key) {
        case "id":
          return (
            ((a.alert_id || "") as string).localeCompare(
              (b.alert_id || "") as string,
              undefined,
              {
                numeric: true,
                sensitivity: "base",
              }
            ) * dirMul
          );
        case "merchant":
          return (
            (a.customer_name || a.merchant || "")
              .toLowerCase()
              .localeCompare(
                (b.customer_name || b.merchant || "").toLowerCase()
              ) * dirMul
          );
        case "priority": {
          const rank = { low: 1, medium: 2, high: 3 } as Record<string, number>;
          const av = rank[(a.priority || a.severity || "").toLowerCase()] || 0;
          const bv = rank[(b.priority || b.severity || "").toLowerCase()] || 0;
          return (av - bv) * dirMul;
        }
        case "status": {
          const rank = { open: 1, closed: 2, pending_review: 3 } as Record<
            string,
            number
          >;
          const av = rank[normalizeStatus(a.status)] || 99;
          const bv = rank[normalizeStatus(b.status)] || 99;
          return (av - bv) * dirMul;
        }
        case "sla": {
          const av = a.sla_target_hours ?? Number.POSITIVE_INFINITY;
          const bv = b.sla_target_hours ?? Number.POSITIVE_INFINITY;
          return (av - bv) * dirMul;
        }
      }
    });
  }, [filtered, sort]);

  // pagination
  const { page, setPage, totalPages, pageItems, startIndex, endIndex } =
    usePagination(sorted, 10);

  // KPI rollups
  const totals = useMemo(() => {
    return {
      assigned: cases.length,
      high: cases.filter(
        (c) => (c.priority || c.severity || "").toLowerCase() === "high"
      ).length,
      pending: cases.filter(
        (c) => normalizeStatus(c.status) === "pending_review"
      ).length,
      closed: cases.filter((c) => normalizeStatus(c.status) === "closed")
        .length,
    };
  }, [cases]);

  // navigate to alert
  const openAlert = (id: string) => {
    if (!id) return;
    try {
      localStorage.setItem(
        "copilot.openAlert",
        JSON.stringify({
          alert: id,
          priority: priorityFilter,
          status: statusFilter,
          q: searchQ,
        })
      );
    } catch {}
    router.push(`/app?alert=${encodeURIComponent(id)}`);
  };

  // Main column content
  const main = (
    <>
      {/* KPI cards */}
      <KpiCards
        values={{
          assigned: totals.assigned,
          high: totals.high,
          pending: totals.pending,
          closed: totals.closed,
        }}
        onApplyFilter={(k: KpiCardKey) => {
          if (k === "high") setPriorityFilter("high");
          if (k === "pending") setStatusFilter("pending_review");
          if (k === "assigned") {
            setPriorityFilter("all");
            setStatusFilter("all");
          }
        }}
      />

      {/* Alerts block */}
      <section className="rounded-2xl bg-[#e2e7f5] dark:bg-gray-900/70 p-6 shadow-sm border border-[#d5dbe9] dark:border-gray-800 space-y-4 mt-section-gap">
        <AlertsFilters
          priority={priorityFilter}
          status={statusFilter}
          onPriority={setPriorityFilter}
          onStatus={setStatusFilter}
        />

        {loading ? (
          <div className="p-6 bg-white dark:bg-gray-800 rounded-lg border">
            Loading…
          </div>
        ) : sorted.length === 0 ? (
          <div className="p-6 bg-white dark:bg-gray-800 rounded-lg border">
            No alerts match your filters.
          </div>
        ) : (
          <>
            <AlertsList
              cases={pageItems}
              onOpen={openAlert}
              onSort={(k) => toggle(k)}
              activeSort={sort}
              pagedMeta={{ startIndex, endIndex, total: sorted.length }}
            />

            {/* Combined footer row: "Showing…" + Pagination side by side */}
            <div className="mt-section-gap flex flex-col sm:flex-row items-center justify-between gap-section-gap">
              <div className="text-sm">
                Showing{" "}
                <span className="font-medium">
                  {startIndex}-{endIndex}
                </span>{" "}
                of {sorted.length}
              </div>
              <Pagination
                page={page}
                setPage={setPage}
                totalPages={totalPages}
              />
            </div>
          </>
        )}
      </section>
    </>
  );

  // Sidebar content (right of the centered main column on md+)
  const sidebar = (
    <div className="flex flex-col gap-section-gap">
      <div className="p-4 rounded-2xl bg-white shadow-sm dark:bg-gray-800/80 border sticky top-6">
        <h3 className="font-semibold mb-2">AI Insights</h3>
        <ul className="space-y-2 text-sm">
          <li>3 cases flagged with unusual transaction patterns</li>
          <li>2 accounts show suspicious activity</li>
          <li>Copilot suggests reviewing high-value refunds first</li>
        </ul>
      </div>

      <div className="p-4 rounded-2xl bg-white shadow-sm dark:bg-gray-800/80 border sticky top-[20rem]">
        <h3 className="font-semibold mb-2">Notifications</h3>
        <div className="text-sm">No new system alerts</div>
      </div>
    </div>
  );

  return (
    <PageLayout
      header={
        <HeaderBar
          // If your HeaderBar expects different props, adjust here.
          currentUser={currentUser}
          searchValue={search}
          onSearchChange={setSearch}
          onLogoClick={() => router.push("/")}
          onAdminClick={() => router.push("/admin")}
          onToggleDarkMode={() =>
            document.documentElement.classList.toggle("dark")
          }
          onLogout={async () => {
            await apiLogout();
            window.location.href = "/login";
          }}
        />
      }
    >
      <SidebarBody main={main} sidebar={sidebar} />
    </PageLayout>
  );
}
