// /app/dashboard/page.tsx
"use client";
import React, { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { me as apiMe, logout as apiLogout } from "@/lib/auth";
import { useRouter } from "next/navigation";
import { CaseType, normalizeFilter, normalizeStatus } from "@/lib/cases";
import { useDebounced } from "@/hooks/useDebounced";
import { useSingleSort } from "@/hooks/useSingleSort";
import { usePagination } from "@/hooks/usePagination";
import HeaderBar from "@/components/HeaderBar";
import PageLayout from "@/components/PageLayout";
import KpiCards, { KpiCardKey } from "@/components/KpiCards";
import SidebarLayout from "@/components/layout/SidebarLayout";
import { AlertsFilters } from "@/components/AlertsFilters";
import { AlertsList, SortKey } from "@/components/AlertsList";
import { Pagination } from "@/components/Pagination";

export default function DashboardPage() {
  const router = useRouter();
  const [cases, setCases] = useState<CaseType[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<{
    id: number;
    email: string;
    roles?: string[];
  } | null>(null);

  const [search, setSearch] = useState("");
  const searchQ = useDebounced(search, 150);
  const [priorityFilter, setPriorityFilter] = useState<
    "all" | "low" | "medium" | "high"
  >("all");
  const [statusFilter, setStatusFilter] = useState<
    "all" | "open" | "pending_review" | "closed"
  >("all");

  // sort (matches columns in AlertsList)
  const valid: readonly SortKey[] = [
    "id",
    "merchant",
    "priority",
    "status",
    "sla",
  ];
  const { sort, toggle } = useSingleSort(valid);

  useEffect(() => {
    (async () => {
      try {
        setCases((await api("/cases/my")) ?? []);
      } finally {
        setLoading(false);
      }
    })();
  }, []);
  useEffect(() => {
    (async () => {
      try {
        setCurrentUser(await apiMe());
      } catch {
        setCurrentUser(null);
      }
    })();
  }, []);

  const filtered = useMemo(
    () =>
      cases.filter((c) => {
        if (
          priorityFilter !== "all" &&
          (c.priority || c.severity || "").toLowerCase() !== priorityFilter
        )
          return false;
        const desired = normalizeFilter(statusFilter);
        if (desired !== "all" && normalizeStatus(c.status) !== desired)
          return false;
        if (searchQ.trim()) {
          const q = searchQ.toLowerCase();
          const pri = (c.priority || c.severity || "").toLowerCase();
          const statRaw = (c.status || "").toLowerCase();
          const statNorm = normalizeStatus(c.status)
            .toString()
            .replace(/_/g, " ");
          return (
            (c.alert_id || "").toLowerCase().includes(q) ||
            (c.customer_name || c.merchant || "").toLowerCase().includes(q) ||
            pri.includes(q) ||
            statRaw.includes(q) ||
            statNorm.includes(q)
          );
        }
        return true;
      }),
    [cases, priorityFilter, statusFilter, searchQ]
  );

  const sorted = useMemo(() => {
    if (!sort) return filtered;
    const dirMul = sort.dir === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) => {
      switch (sort.key) {
        case "id":
          return (
            (a.alert_id || "").localeCompare(b.alert_id || "", undefined, {
              numeric: true,
              sensitivity: "base",
            }) * dirMul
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
          const rank = { open: 1, closed: 2 } as Record<string, number>;
          const av = rank[(a.status || "").toLowerCase()] || 99;
          const bv = rank[(b.status || "").toLowerCase()] || 99;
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

  const { page, setPage, totalPages, pageItems, startIndex, endIndex } =
    usePagination(sorted, 10);

  const totals = {
    assigned: cases.length,
    high: cases.filter(
      (c) => (c.priority || c.severity || "").toLowerCase() === "high"
    ).length,
    pending: cases.filter((c) => normalizeStatus(c.status) === "pending_review")
      .length,
    closed: cases.filter((c) => normalizeStatus(c.status) === "closed").length,
  };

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

  const main = (
    <>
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

      <section className="rounded-2xl bg-[#e2e7f5] dark:bg-gray-900/70 p-6 shadow-sm border border-[#d5dbe9] dark:border-gray-800 space-y-4">
        <AlertsFilters
          priority={priorityFilter}
          status={statusFilter}
          onPriority={setPriorityFilter}
          onStatus={setStatusFilter}
        />
        {loading ? (
          <div className="p-6 bg-white rounded-lg border dark:bg-gray-800">
            Loading...
          </div>
        ) : sorted.length === 0 ? (
          <div className="p-6 bg-white rounded-lg border dark:bg-gray-800">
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

            {/* Combined footer: Showing… + Pagination side by side */}
            <div className="mt-3 flex flex-col sm:flex-row items-center justify-between gap-3">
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

  const sidebar = (
    <>
      <div className="p-4 rounded-2xl bg-white shadow-sm dark:bg-gray-800/80 border sticky top-6">
        <h3 className="font-semibold mb-2">AI Insights</h3>
        <ul className="space-y-2 text-sm">
          <li>3 cases flagged with unusual transaction patterns</li>
          <li>2 accounts show suspicious activity</li>
          <li>Copilot suggests reviewing high-value refunds first</li>
        </ul>
      </div>
      <div className="p-4 rounded-2xl bg-white shadow-sm dark:bg-gray-800/80 border sticky top-40">
        <h3 className="font-semibold mb-2">Notifications</h3>
        <div className="text-sm">No new system alerts</div>
      </div>
    </>
  );

  return (
    <PageLayout
      header={
        <HeaderBar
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
      backgroundVariant="blue-split"
    >
      <SidebarLayout main={main} sidebar={sidebar} />
    </PageLayout>
  );
}
