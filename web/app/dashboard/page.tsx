"use client";
import React, { useEffect, useState } from "react";
// Switched to MaterialIcon for all UI icons on this page
import PrioritySelect from "@/components/PrioritySelect";
import StatusSelect from "@/components/StatusSelect";
// icon glyphs are rendered with MaterialIcon below
import MaterialIcon, { ICON_KEYS, IconProvider } from '@/components/MaterialIcon';
import IconBadge from '@/components/IconBadge';
import { api } from "@/lib/api";
import { useRouter } from "next/navigation";
import { me as apiMe, logout as apiLogout } from "@/lib/auth";
import HeaderBar from "../../components/HeaderBar";
import PageLayout from "../../components/PageLayout";

type CaseType = {
  alert_id: string;
  priority?: string;
  severity?: string;
  status?: string;
  assigned_at?: string;
  assigned_to?: number; // user id of assignee
  sla_due?: string;
  sla_target_hours?: number; // SLA target (hours) from backend
  customer_name?: string;
  merchant?: string;
};

export default function DashboardPage() {
  const [cases, setCases] = useState<CaseType[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<{ id: number; email: string; roles?: string[] } | null>(null);
  const router = useRouter();
  // Header user menu state now encapsulated in DashboardHeader component
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState(search);
  const [priorityFilter, setPriorityFilter] = useState<"all" | "low" | "medium" | "high">("all");
  const [statusFilter, setStatusFilter] = useState<string | "all">("all");
  const [currentPage, setCurrentPage] = useState<number>(1);
  // Single-column sorting: primary sort only (stack holds at most one { key, dir })
  type SortKey = 'id' | 'merchant' | 'priority' | 'status' | 'assignee' | 'sla';
  const visibleColumns: SortKey[] = React.useMemo(() => ['id', 'merchant', 'priority', 'status', 'sla'], []);
  const [sortStack, setSortStack] = useState<Array<{ key: SortKey; dir: 'asc' | 'desc' }>>([]);
  // primarySort intentionally unused here; kept for clarity of primary-related helpers
  // const primarySort = sortStack[0];
  const getSortDir = (k: SortKey) => sortStack.find(s => s.key === k)?.dir ?? null;
  const getSortIndex = (k: SortKey) => sortStack.findIndex(s => s.key === k);

  const serializeSortStack = React.useCallback((stack: Array<{ key: SortKey; dir: 'asc' | 'desc' }>) => stack.map(s => `${s.key}:${s.dir}`).join(','), []);
  const parseSortParam = React.useCallback((raw?: string) => {
    if (!raw) return null;
    const parts = raw.split(',').map(p => p.split(':'));
    const out: Array<{ key: SortKey; dir: 'asc' | 'desc' }> = [];
    for (const [k, d] of parts) {
      if (!k || !d) continue;
      const key = k as SortKey;
      const dir = d === 'desc' ? 'desc' : 'asc';
      if (visibleColumns.includes(key)) out.push({ key, dir });
    }
    return out.length ? out : null;
  }, [visibleColumns]);

  // Persist sortStack to URL and localStorage
  useEffect(() => {
    try {
      const raw = serializeSortStack(sortStack);
      const url = new URL(window.location.href);
      if (raw) url.searchParams.set('sort', raw);
      else url.searchParams.delete('sort');
      window.history.replaceState({}, '', url.toString());
      localStorage.setItem('dashboardSort', raw);
    } catch (e) {
      // ignore
    }
  }, [sortStack, serializeSortStack]);

  // Hydrate sortStack on mount: URL > localStorage > default empty (show icons only after user interaction)
  useEffect(() => {
    try {
      const url = new URL(window.location.href);
      const fromUrl = parseSortParam(url.searchParams.get('sort') || undefined);
      if (fromUrl && fromUrl.length > 0) {
        setSortStack(fromUrl.slice(0, 1));
        return;
      }
      const fromStorageRaw = localStorage.getItem('dashboardSort');
      const fromStorage = parseSortParam(fromStorageRaw || undefined);
      if (fromStorage && fromStorage.length > 0) {
        setSortStack(fromStorage.slice(0, 1));
        return;
      }
    } catch (e) {
      // ignore
    }
    // default: no sort selected so icons only appear after a click
    setSortStack([]);
  }, [parseSortParam, visibleColumns]);
  const PAGE_SIZE = 10;

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const data = await api("/cases/my");
        if (mounted) setCases(data || []);
      } catch (e) {
        try { router.replace("/login"); } catch (_) {}
      } finally { if (mounted) setLoading(false); }
    })();
    return () => { mounted = false; };
  }, [router]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try { const u = await apiMe(); if (mounted) setCurrentUser(u); } catch (e) { if (mounted) setCurrentUser(null); }
    })();
    return () => { mounted = false; };
  }, []);

  const toggleDarkMode = () => document.documentElement.classList.toggle('dark');
  const doLogout = async () => { await apiLogout(); window.location.href = '/login'; };

  const totalAssigned = cases.length;
  const highPriority = cases.filter((c) => (c.priority || c.severity || "").toString().toLowerCase() === "high").length;

  // Normalize backend status strings to our canonical values used by the UI/select component.
  // This allows statusFilter to match values like 'Pending Review', 'pending-review', 'in_review', etc.
  const normalizeStatus = (s?: string): 'open' | 'pending_review' | 'closed' | 'unknown' => {
    const raw = (s || '').toString().toLowerCase().trim();
    // Treat missing/empty backend status as 'open' (UI displays empty as Open elsewhere)
    if (!raw) return 'open';
    if (raw.includes('closed') || raw.includes('resolved') || raw.includes('complete')) return 'closed';
    if (raw.includes('pending') || raw.includes('review') || raw.includes('in_review') || raw.includes('under review') || raw.includes('under_review')) return 'pending_review';
    if (raw.includes('open') || raw.includes('new') || raw.includes('active')) return 'open';
    return 'unknown';
  };

  // Normalize incoming filter values (from URL, components, or other code) into the canonical keys
  // that the StatusSelect component and normalizeStatus use.
  const normalizeFilter = (v?: string | null): 'all' | 'open' | 'pending_review' | 'closed' => {
    const raw = (v || '').toString().toLowerCase().trim();
    if (!raw || raw === 'all') return 'all';
    if (raw.includes('closed') || raw.includes('resolved') || raw.includes('complete')) return 'closed';
    if (raw.includes('pending') || raw.includes('review') || raw.includes('in_review') || raw.includes('under review') || raw.includes('under_review')) return 'pending_review';
    if (raw.includes('open') || raw.includes('new') || raw.includes('active')) return 'open';
    // default to 'all' when unknown so we don't accidentally filter everything out
    return 'all';
  };

  const pendingActions = cases.filter((c) => {
    const n = normalizeStatus(c.status);
    return n === 'pending_review';
  }).length;
  const closedThisWeek = cases.filter((c) => normalizeStatus(c.status) === 'closed').length;

  const filteredCases = cases.filter((c) => {
    if (priorityFilter !== "all") {
      if (((c.priority || c.severity) || "").toString().toLowerCase() !== priorityFilter) return false;
    }
    const desiredStatus = normalizeFilter(statusFilter as string);
    if (desiredStatus !== 'all') {
      const n = normalizeStatus((c.status || '') as string);
      if (n !== desiredStatus) return false;
    }
    if ((debouncedSearch || '').trim()) {
      const q = (debouncedSearch || '').trim().toLowerCase();
      const priorityVal = ((c.priority || c.severity) || '').toString().toLowerCase();
      const statusRaw = (c.status || '').toString().toLowerCase();
      const statusNorm = normalizeStatus(c.status).toString().toLowerCase().replace(/_/g, ' ');
      return (
        (c.alert_id || "").toString().toLowerCase().includes(q) ||
        ((c.customer_name || c.merchant) || "").toString().toLowerCase().includes(q) ||
        priorityVal.includes(q) ||
        statusRaw.includes(q) ||
        statusNorm.includes(q)
      );
    }
    return true;
  });

  // Pagination helpers
  const totalPages = Math.max(1, Math.ceil(filteredCases.length / PAGE_SIZE));
  useEffect(() => {
    // reset to first page when filters/search change (use debounced search)
    setCurrentPage(1);
  }, [debouncedSearch, priorityFilter, statusFilter]);

  // Debounce the live search so filtering happens responsively while typing
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 150);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    // clamp current page if filtered length changes
    if (currentPage > totalPages) setCurrentPage(totalPages);
  }, [currentPage, totalPages]);

  const startIndex = filteredCases.length === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1;
  const endIndex = Math.min(filteredCases.length, currentPage * PAGE_SIZE);
  // Comparator helper returns ordering for given key & direction. Stable sort achieved by pairing with original index.
  const compareBy = React.useCallback((a: CaseType, b: CaseType, key: SortKey, dir: 'asc' | 'desc'): number => {
    // Helper to ensure stable fallbacks
    const dirMul = dir === 'asc' ? 1 : -1;
    switch (key) {
      case 'id': {
        const av = (a.alert_id || '').toString();
        const bv = (b.alert_id || '').toString();
        // Alphanumeric (natural) compare using localeCompare with numeric option
        return av.localeCompare(bv, undefined, { numeric: true, sensitivity: 'base' }) * dirMul;
      }
      case 'merchant': {
        const av = ((a.customer_name || a.merchant) || '').toString().toLowerCase();
        const bv = ((b.customer_name || b.merchant) || '').toString().toLowerCase();
        return av.localeCompare(bv) * dirMul;
      }
      case 'priority': {
        // Custom priority rank map: low < medium < high (asc). When desc invert via dirMul.
        const rank: Record<string, number> = { low: 1, medium: 2, high: 3 };
        const av = rank[(a.priority || a.severity || '').toString().toLowerCase()] || 0;
        const bv = rank[(b.priority || b.severity || '').toString().toLowerCase()] || 0;
        if (av === bv) return 0; // stable tie handled later
        return (av - bv) * dirMul;
      }
      case 'status': {
        // Explicit ordering open < closed; unknown statuses grouped after open before closed by default mapping
        const rank: Record<string, number> = { open: 1, closed: 2 };
        const av = rank[(a.status || '').toString().toLowerCase()] || 99;
        const bv = rank[(b.status || '').toString().toLowerCase()] || 99;
        if (av === bv) return 0;
        return (av - bv) * dirMul;
      }
      case 'assignee': {
        // Use numeric assigned_to if present; treat missing as empty. Nulls after in asc.
        const aVal = a.assigned_to == null ? '' : String(a.assigned_to);
        const bVal = b.assigned_to == null ? '' : String(b.assigned_to);
        const aEmpty = aVal === '';
        const bEmpty = bVal === '';
        if (aEmpty && bEmpty) return 0;
        if (aEmpty !== bEmpty) {
          return aEmpty ? (1 * (dir === 'asc' ? 1 : -1)) : (-1 * (dir === 'asc' ? 1 : -1));
        }
        return aVal.toLowerCase().localeCompare(bVal.toLowerCase()) * dirMul;
      }
      case 'sla': {
        // Numeric compare of SLA hours. Nulls sort last in asc, first in desc.
        const avRaw = a.sla_target_hours;
        const bvRaw = b.sla_target_hours;
        const aEmpty = avRaw == null;
        const bEmpty = bvRaw == null;
        if (aEmpty && bEmpty) return 0;
        if (aEmpty !== bEmpty) {
          return aEmpty ? (1 * (dir === 'asc' ? 1 : -1)) : (-1 * (dir === 'asc' ? 1 : -1));
        }
        const av = Number(avRaw);
        const bv = Number(bvRaw); /* ensure numeric */
        if (av === bv) return 0;
        return (av - bv) * dirMul;
      }
    }
  }, []);
  const sortedCases = React.useMemo(() => {
    if (!sortStack || sortStack.length === 0) return filteredCases;
    // Stable sort by decorating with original index and applying the stack in order
    return filteredCases
      .map((c, i) => ({ c, i }))
      .sort((x, y) => {
        for (const s of sortStack) {
          const res = compareBy(x.c, y.c, s.key, s.dir);
          if (res !== 0) return res;
        }
        // Stable tie-breaker
        return x.i - y.i;
      })
      .map(x => x.c);
  }, [filteredCases, sortStack, compareBy]);

  const paginatedCases = sortedCases.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  // Open alert in Copilot: navigate to the chat app with query params (alert + summarize task)
  const openAlert = React.useCallback((alertId: string) => {
    if (!alertId) return;
    // Store the alert/context in localStorage as a backstop
    try {
      const payload = {
        alert: alertId,
        priority: priorityFilter,
        status: statusFilter as string,
        q: debouncedSearch,
      };
      localStorage.setItem('copilot.openAlert', JSON.stringify(payload));
    } catch (e) {
      // ignore storage issues
    }
    // Navigate to the chat app; the chat will run summarize once fully loaded
    router.push(`/app?alert=${encodeURIComponent(alertId)}`);
  }, [router, priorityFilter, statusFilter, debouncedSearch]);

  function toggleSort(key: SortKey) {
    setSortStack(prev => {
      const cur = prev[0];
      if (cur && cur.key === key) {
        // toggle direction
        const flipped: 'asc' | 'desc' = cur.dir === 'asc' ? 'desc' : 'asc';
        return [{ key, dir: flipped }];
      }
      // set new primary sort
      return [{ key, dir: 'asc' }];
    });
  }

  // Small helper to render sort icon area for a column. Inactive columns show faint up/down chevrons;
  // the active column shows a single chevron indicating direction.
  const SortIcon = ({ k }: { k: SortKey }) => {
    const idx = getSortIndex(k);
    const dir = getSortDir(k);
    if (idx >= 0) {
        return dir === 'asc'
          ? <MaterialIcon name={ICON_KEYS.SORT_ASC} size={16} className="text-gray-700 dark:text-gray-100" />
          : <MaterialIcon name={ICON_KEYS.SORT_DESC} size={16} className="text-gray-700 dark:text-gray-100" />;
      }
    return null;
  };

  // Reset to first page when sort changes
  useEffect(() => { setCurrentPage(1); }, [sortStack]);

  function applyCardFilter(card: string) {
    if (card === "high") setPriorityFilter("high");
    if (card === "pending") setStatusFilter("pending_review");
    if (card === "assigned") { setPriorityFilter("all"); setStatusFilter("all"); }
  }

  const getPriorityColor = (p?: string) => {
    const val = (p || "").toString().toLowerCase();
    // return small pill classes (text-xs, px-2.5 py-1)
    // Return a neutral text-only pill (no background) to avoid gray blocks
    return "inline-block rounded-full px-2.5 py-1 text-xs font-medium text-gray-700 dark:text-gray-200";
  };

  const getSLAColor = (h?: number) => {
    if (h == null) return "inline-block rounded-full px-2 py-0.5 text-xs font-medium bg-gray-100 text-gray-700 dark:bg-gray-800/40";
    // Typical targets: 24 / 48 / 72. Map shortest to most urgent color.
    if (h <= 24) return "inline-block rounded-full px-2 py-0.5 text-xs font-medium bg-rose-100 text-rose-800 dark:bg-rose-900/30";
    if (h <= 48) return "inline-block rounded-full px-2 py-0.5 text-xs font-medium bg-amber-100 text-amber-800 dark:bg-amber-900/30";
    return "inline-block rounded-full px-2 py-0.5 text-xs font-medium bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30";
  };

  const toProperCase = (s?: string) => {
    if (!s) return '';
    const t = s.toString().replace(/[_-]+/g, ' ').toLowerCase();
    return t.replace(/\b\w/g, (ch) => ch.toUpperCase());
  };

  return (
      <IconProvider value={{ variant: 'outlined', size: 16 }}>
        <PageLayout
      header={
        <HeaderBar
          currentUser={currentUser}
          searchValue={search}
          onSearchChange={setSearch}
          onLogoClick={() => router.push("/")}
          onAdminClick={() => router.push("/admin")}
          onToggleDarkMode={toggleDarkMode}
          onLogout={doLogout}
        />
      }
      backgroundVariant="blue-split"
    >
      <main className="p-10 mt-6 sm:mt-8 md:mt-12">
        <div className="max-w-7xl mx-auto">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 items-start">
            <div className="sm:col-span-2 flex flex-col gap-6">
              {/* KPIs as direct children of the left column */}
              <div
                data-section="kpi-cards"
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
              >
                <button
                  onClick={() => applyCardFilter("assigned")}
                  className="p-4 rounded-2xl bg-white shadow-sm hover:shadow-md transform hover:-translate-y-0.5 transition-all text-left flex items-center gap-3 dark:bg-gray-800/80 cursor-pointer border border-transparent hover:border-slate-200 dark:border-gray-700 dark:border-opacity-40 dark:hover:border-gray-600"
                >
                  <IconBadge
                    gradient="from-blue-100 to-blue-50"
                    ring="ring-blue-200"
                    fg="text-blue-700"
                    size="h-10 w-10"
                  >
                    <MaterialIcon
                      name={ICON_KEYS.ASSIGNMENT}
                    />
                  </IconBadge>
                  <div>
                    <div className="kpi-label">Alerts Assigned</div>
                    <div className="kpi-number mt-1">{totalAssigned}</div>
                  </div>
                </button>

                <button
                  onClick={() => applyCardFilter("high")}
                  className="p-4 rounded-2xl bg-white shadow-sm hover:shadow-md transform hover:-translate-y-0.5 transition-all text-left flex items-center gap-3 dark:bg-gray-800/80 cursor-pointer border border-transparent hover:border-slate-200 dark:border-gray-700 dark:border-opacity-40 dark:hover:border-gray-600"
                >
                  <IconBadge
                    gradient={"from-rose-100 to-rose-50"}
                    ring={"ring-rose-200"}
                    fg={"text-rose-700"}
                    size={"h-10 w-10"}
                  >
                    <MaterialIcon name={ICON_KEYS.FIRE} size={18} className="text-rose-700" aria-hidden />
                  </IconBadge>
                  <div>
                    <div className="kpi-label text-rose-700">High Priority</div>
                    <div className="kpi-number mt-1 text-rose-700">
                      {highPriority}
                    </div>
                  </div>
                </button>

                <button
                  onClick={() => applyCardFilter("pending")}
                  className="p-4 rounded-2xl bg-white shadow-sm hover:shadow-md transform hover:-translate-y-0.5 transition-all text-left flex items-center gap-3 dark:bg-gray-800/80 cursor-pointer border border-transparent hover:border-slate-200 dark:border-gray-700 dark:border-opacity-40 dark:hover:border-gray-600"
                >
                  <IconBadge
                    gradient={"from-amber-100 to-amber-50"}
                    ring={"ring-amber-200"}
                    fg={"text-amber-800"}
                    size={"h-10 w-10"}
                  >
                    <MaterialIcon name={ICON_KEYS.PENDING_ACTIONS} size={18} className="text-amber-800" aria-hidden />
                  </IconBadge>
                  <div>
                    <div className="kpi-label">Pending Actions</div>
                    <div className="kpi-number mt-1 text-amber-800">
                      {pendingActions}
                    </div>
                  </div>
                </button>

                <button className="p-4 rounded-2xl bg-white shadow-sm hover:shadow-md transform hover:-translate-y-0.5 transition-all text-left flex items-center gap-3 dark:bg-gray-800/80 cursor-pointer border border-transparent hover:border-slate-200 dark:border-gray-700 dark:border-opacity-40 dark:hover:border-gray-600">
                  <IconBadge
                    gradient={"from-emerald-100 to-emerald-50"}
                    ring={"ring-emerald-200"}
                    fg={"text-emerald-800"}
                    size={"h-10 w-10"}
                  >
                    <MaterialIcon name={ICON_KEYS.CHECK} size={18} className="text-emerald-800" aria-hidden />
                  </IconBadge>
                  <div>
                    <div className="kpi-label">Closed This Week</div>
                    <div className="kpi-number mt-1 text-emerald-800">
                      {closedThisWeek}
                    </div>
                  </div>
                </button>
              </div>

              <div
                data-section="alerts-card"
                className="rounded-2xl bg-[#e2e7f5] dark:bg-gray-900/70 p-6 shadow-sm border border-[#d5dbe9] dark:border-gray-800 w-full max-w-4xl mx-auto space-y-4"
              >
                <div
                  data-section="filters"
                  className="flex flex-col sm:flex-row items-start sm:items-center gap-3 mb-8"
                >
                  <div className="flex items-center gap-2 w-full sm:w-auto">
                    <div>
                      <PrioritySelect
                        value={priorityFilter}
                        onChange={(v) => setPriorityFilter(v)}
                      />
                    </div>

                    <div>
                      <StatusSelect
                        value={normalizeFilter(statusFilter as string)}
                        onChange={(v) => setStatusFilter(v)}
                      />
                    </div>
                  </div>
                  {/* Removed top inline showing count per request; footer still displays overall range */}
                </div>

                <div className="mt-4">
                  {loading ? (
                    <div className="p-6 bg-white rounded-lg border dark:bg-gray-800 dark:text-gray-200 dark:border-gray-800">
                      Loading...
                    </div>
                  ) : filteredCases.length === 0 ? (
                    <div className="p-6 bg-white rounded-lg border text-gray-600 dark:bg-gray-800 dark:text-gray-200 dark:border-gray-800">
                      No alerts match your filters.
                    </div>
                  ) : (
                    <>
                      {/* Table card wrapper (only around the table, preserves surrounding layout) */}
                      <div
                        data-section="alerts-table"
                        className="w-full overflow-hidden rounded-xl"
                      >
                        {/* Desktop/tablet view: visible from md+ */}
                        <div className="hidden md:block w-full overflow-x-auto">
                          <div role="table" className="w-full">
                            {/* header row (grid) */}
                            <div
                              role="rowgroup"
                              className="sticky top-0 z-10 bg-transparent"
                            >
                              <div
                                role="row"
                                className="grid grid-cols-[repeat(5,1fr)_3.5rem] gap-3 items-center px-3 py-1.5 text-sm font-medium text-gray-600 dark:text-gray-300"
                              >
                                <div
                                  role="columnheader"
                                  tabIndex={0}
                                  onClick={() => toggleSort("id")}
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter" || e.key === " ") {
                                      e.preventDefault();
                                      toggleSort("id");
                                    }
                                  }}
                                  aria-sort={
                                    getSortIndex("id") >= 0
                                      ? getSortDir("id") === "asc"
                                        ? "ascending"
                                        : "descending"
                                      : "none"
                                  }
                                  className="cursor-pointer flex items-center justify-between"
                                >
                                  <span className="ml-1">Alert ID</span>
                                  <div className="ml-2">
                                    <SortIcon k={"id"} />
                                  </div>
                                </div>

                                <div
                                  role="columnheader"
                                  tabIndex={0}
                                  onClick={() => toggleSort("merchant")}
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter" || e.key === " ") {
                                      e.preventDefault();
                                      toggleSort("merchant");
                                    }
                                  }}
                                  aria-sort={
                                    getSortIndex("merchant") >= 0
                                      ? getSortDir("merchant") === "asc"
                                        ? "ascending"
                                        : "descending"
                                      : "none"
                                  }
                                  className="cursor-pointer flex items-center justify-between"
                                >
                                  <span className="">Merchant</span>
                                  <div className="ml-2">
                                    <SortIcon k={"merchant"} />
                                  </div>
                                </div>

                                <div
                                  role="columnheader"
                                  tabIndex={0}
                                  onClick={() => toggleSort("priority")}
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter" || e.key === " ") {
                                      e.preventDefault();
                                      toggleSort("priority");
                                    }
                                  }}
                                  aria-sort={
                                    getSortIndex("priority") >= 0
                                      ? getSortDir("priority") === "asc"
                                        ? "ascending"
                                        : "descending"
                                      : "none"
                                  }
                                  className="cursor-pointer flex items-center justify-between"
                                >
                                  <span className="">Priority</span>
                                  <div className="ml-2">
                                    <SortIcon k={"priority"} />
                                  </div>
                                </div>

                                <div
                                  role="columnheader"
                                  tabIndex={0}
                                  onClick={() => toggleSort("status")}
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter" || e.key === " ") {
                                      e.preventDefault();
                                      toggleSort("status");
                                    }
                                  }}
                                  aria-sort={
                                    getSortIndex("status") >= 0
                                      ? getSortDir("status") === "asc"
                                        ? "ascending"
                                        : "descending"
                                      : "none"
                                  }
                                  className="cursor-pointer flex items-center justify-between"
                                >
                                  <span className="">Status</span>
                                  <div className="ml-2">
                                    <SortIcon k={"status"} />
                                  </div>
                                </div>

                                <div
                                  role="columnheader"
                                  tabIndex={0}
                                  onClick={() => toggleSort("sla")}
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter" || e.key === " ") {
                                      e.preventDefault();
                                      toggleSort("sla");
                                    }
                                  }}
                                  aria-sort={
                                    getSortIndex("sla") >= 0
                                      ? getSortDir("sla") === "asc"
                                        ? "ascending"
                                        : "descending"
                                      : "none"
                                  }
                                  className="cursor-pointer flex items-center justify-between"
                                >
                                  <span className="">SLA (hrs)</span>
                                  <div className="ml-2">
                                    <SortIcon k={"sla"} />
                                  </div>
                                </div>

                                <div className="text-center">Copilot</div>
                              </div>
                            </div>

                            {/* body: card-like rows that use the same grid template */}
                            <div role="rowgroup" className="mt-4">
                              {paginatedCases.map((c: CaseType) => (
                                <div
                                  role="row"
                                  key={c.alert_id}
                                  className="mb-4"
                                >
                                  <div
                                    tabIndex={0}
                                    role="button"
                                    onClick={() => openAlert(c.alert_id)}
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter" || e.key === " ") {
                                        e.preventDefault();
                                        openAlert(c.alert_id);
                                      }
                                    }}
                                    className="p-3 bg-white dark:bg-gray-900 rounded-xl shadow-sm cursor-pointer transform-gpu transition-transform duration-200 hover:-translate-y-1 hover:shadow-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 will-change-transform"
                                  >
                                    <div className="grid grid-cols-[repeat(5,1fr)_3.5rem] gap-3 items-center">
                                      <div className="font-mono text-sm text-gray-700 dark:text-gray-300">
                                        {c.alert_id}
                                      </div>
                                      <div className="text-sm font-medium text-gray-700 dark:text-gray-300">
                                        {toProperCase(
                                          c.customer_name || c.merchant
                                        ) || "—"}
                                      </div>
                                      <div className="text-sm">
                                        <span
                                          className={getPriorityColor(
                                            c.priority || c.severity
                                          )}
                                        >
                                          {c.priority || c.severity
                                            ? toProperCase(
                                                c.priority || c.severity
                                              )
                                            : "—"}
                                        </span>
                                      </div>
                                      <div className="text-sm text-gray-700 dark:text-gray-300">
                                        {toProperCase(c.status) || "Open"}
                                      </div>
                                      <div className="text-sm">
                                        <span
                                          className={getSLAColor(
                                            c.sla_target_hours
                                          )}
                                        >
                                          {c.sla_target_hours != null
                                            ? c.sla_target_hours
                                            : "—"}
                                        </span>
                                      </div>
                                      <div className="flex justify-center">
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            openAlert(c.alert_id);
                                          }}
                                          title="Open in Copilot"
                                          aria-label="Open in Copilot"
                                          className="inline-flex items-center justify-center h-9 w-9 rounded-full hover:bg-gray-100 dark:hover:bg-gray-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                                        >
                                          <MaterialIcon name={ICON_KEYS.OPEN} className="text-gray-700 dark:text-gray-100" aria-hidden />
                                        </button>
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>

                        {/* Mobile view: stacked cards for small screens */}
                        <div className="md:hidden space-y-2 pb-3">
                          {paginatedCases.map((c: CaseType) => (
                            <div
                              key={`mobile-${c.alert_id}`}
                              onClick={() => openAlert(c.alert_id)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter" || e.key === " ") {
                                  e.preventDefault();
                                  openAlert(c.alert_id);
                                }
                              }}
                              tabIndex={0}
                              aria-label={`Open alert ${c.alert_id} in Copilot`}
                              className="p-3 bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-full shadow-sm cursor-pointer transform-gpu transition-transform duration-200 hover:-translate-y-1 hover:shadow-xl filter hover:brightness-105 dark:hover:brightness-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 will-change-transform"
                            >
                              <div className="flex items-start gap-3">
                                <div className="flex-1">
                                  <div className="text-sm font-semibold text-gray-800 dark:text-gray-100 text-left">
                                    {toProperCase(
                                      c.customer_name || c.merchant
                                    ) || "—"}
                                  </div>
                                  <div className="mt-1 text-xs text-gray-600 dark:text-gray-300 text-left">
                                    Alert:{" "}
                                    <span className="font-mono text-xs text-gray-700 dark:text-gray-200">
                                      {c.alert_id}
                                    </span>
                                  </div>
                                </div>
                                    <div className="flex-shrink-0">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      openAlert(c.alert_id);
                                    }}
                                    title="Open in Copilot"
                                    aria-label="Open in Copilot"
                                    className="inline-flex items-center justify-center h-9 w-9 rounded-full hover:bg-gray-100 dark:hover:bg-gray-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                                  >
                                    <MaterialIcon name={ICON_KEYS.OPEN} className="text-gray-700 dark:text-gray-100" aria-hidden />
                                  </button>
                                </div>
                              </div>
                              <div className="mt-3 flex items-center gap-4">
                                <div className="text-sm text-gray-700 dark:text-gray-300 text-left">
                                  {toProperCase(c.status) || "Open"}
                                </div>
                                <div>
                                  <span
                                    className={getSLAColor(c.sla_target_hours)}
                                  >
                                    {c.sla_target_hours != null
                                      ? `${c.sla_target_hours}h`
                                      : "SLA —"}
                                  </span>
                                </div>
                              </div>
                              <div className="mt-2">
                                <span
                                  className={getPriorityColor(
                                    c.priority || c.severity
                                  )}
                                >
                                  {c.priority || c.severity
                                    ? toProperCase(c.priority || c.severity)
                                    : "—"}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>

                        {/* Footer: pagination in"Update the grid layout so that both the main content (div className='sm:col-span-2 flex flex-col gap-6') and the sidebar (div className='sm:col-span-1 flex flex-col gap-4') stack vertically under the search bar. Remove the side-by-side grid layout and make each take full width (col-span-full). Maintain vertical spacing (gap-6) between them. KPI cards and the alert table should appear first, followed by AI Insights/Notifications." card */}
                        <div className="border-t border-gray-100 dark:border-gray-800 px-0 py-2 bg-transparent flex items-center justify-between">
                          <div className="text-sm text-gray-600 dark:text-gray-300">
                            Showing{" "}
                            <span className="font-medium text-gray-700 dark:text-gray-200">
                              {startIndex}-{endIndex}
                            </span>{" "}
                            of {filteredCases.length}
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() =>
                                setCurrentPage((p) => Math.max(1, p - 1))
                              }
                              disabled={currentPage === 1}
                              aria-label="Previous page"
                              className="p-2 rounded-md border bg-white dark:bg-gray-800 disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 hover:bg-gray-100 dark:hover:bg-gray-800"
                            >
                              <MaterialIcon name={ICON_KEYS.CHEVRON_LEFT} className="text-gray-700 dark:text-gray-200" aria-hidden />
                            </button>

                            <nav
                              aria-label="Pagination"
                              className="flex items-center gap-1"
                            >
                              {Array.from({ length: totalPages }).map(
                                (_, i) => {
                                  const page = i + 1;
                                  const isActive = currentPage === page;
                                  return (
                                    <button
                                      key={i}
                                      onClick={() => setCurrentPage(page)}
                                      aria-current={
                                        isActive ? "page" : undefined
                                      }
                                      className={`px-3 py-1 rounded-md text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                                        isActive
                                          ? "bg-[#09214f] text-white dark:bg-[#09214f]"
                                          : "bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200"
                                      } border`}
                                    >
                                      {page}
                                    </button>
                                  );
                                }
                              )}
                            </nav>

                            <button
                              onClick={() =>
                                setCurrentPage((p) =>
                                  Math.min(totalPages, p + 1)
                                )
                              }
                              disabled={currentPage === totalPages}
                              aria-label="Next page"
                              className="p-2 rounded-md border bg-white dark:bg-gray-800 disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 hover:bg-gray-100 dark:hover:bg-gray-800"
                            >
                              <MaterialIcon name={ICON_KEYS.CHEVRON_RIGHT} className="text-gray-700 dark:text-gray-200" aria-hidden />
                            </button>
                          </div>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="sm:col-span-1 flex flex-col gap-4">
              <div
                data-section="ai-insights"
                className="p-4 rounded-2xl bg-white shadow-sm hover:shadow-md transform hover:-translate-y-0.5 transition-all dark:bg-gray-800/80 cursor-pointer border border-transparent hover:border-slate-200 dark:border-gray-700 dark:border-opacity-40 dark:hover:border-gray-600 sticky top-6"
              >
                <h3 className="font-semibold mb-2">AI Insights</h3>
                <ul className="space-y-2 text-sm text-gray-700 dark:text-gray-300">
                  <li>3 cases flagged with unusual transaction patterns</li>
                  <li>2 accounts show suspicious activity</li>
                  <li>Copilot suggests reviewing high-value refunds first</li>
                </ul>
              </div>
              <div
                data-section="notifications"
                className="p-4 rounded-2xl bg-white shadow-sm hover:shadow-md transform hover:-translate-y-0.5 transition-all dark:bg-gray-800/80 cursor-pointer border border-transparent hover:border-slate-200 dark:border-gray-700 dark:border-opacity-40 dark:hover:border-gray-600 sticky top-40"
              >
                <h3 className="font-semibold mb-2">Notifications</h3>
                <div className="text-sm text-gray-600 dark:text-gray-300">
                  No new system alerts
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </PageLayout>
    </IconProvider>
  );
}
