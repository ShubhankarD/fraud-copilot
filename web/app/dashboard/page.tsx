"use client";
import React, { useEffect, useState } from "react";
import { ArrowUpRight } from 'lucide-react';
import PrioritySelect from "@/components/PrioritySelect";
import StatusSelect from "@/components/StatusSelect";
import { api } from "@/lib/api";
import { useRouter } from "next/navigation";
import { me as apiMe, logout as apiLogout } from "@/lib/auth";

type CaseType = {
  alert_id: string;
  priority?: string;
  severity?: string;
  status?: string;
  assigned_at?: string;
  sla_due?: string;
  customer_name?: string;
  merchant?: string;
};

export default function DashboardPage() {
  const [cases, setCases] = useState<CaseType[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<{ id: number; email: string; roles?: string[] } | null>(null);
  const router = useRouter();
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [search, setSearch] = useState("");
  const [priorityFilter, setPriorityFilter] = useState<"all" | "low" | "medium" | "high">("all");
  const [statusFilter, setStatusFilter] = useState<string | "all">("all");
  const [currentPage, setCurrentPage] = useState<number>(1);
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
  const pendingActions = cases.filter((c) => (c.status || "").toString().toLowerCase().includes("pending") || (c.status || "").toString().toLowerCase().includes("review")).length;
  const closedThisWeek = cases.filter((c) => (c.status || "").toString().toLowerCase() === "closed").length;

  const filteredCases = cases.filter((c) => {
    if (priorityFilter !== "all") {
      if (((c.priority || c.severity) || "").toString().toLowerCase() !== priorityFilter) return false;
    }
    if (statusFilter !== "all") {
      if (((c.status || "") as string).toLowerCase() !== statusFilter) return false;
    }
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        (c.alert_id || "").toString().toLowerCase().includes(q) ||
        (c.customer_name || "").toString().toLowerCase().includes(q) ||
        (c.merchant || "").toString().toLowerCase().includes(q)
      );
    }
    return true;
  });

  // Pagination helpers
  const totalPages = Math.max(1, Math.ceil(filteredCases.length / PAGE_SIZE));
  useEffect(() => {
    // reset to first page when filters/search change
    setCurrentPage(1);
  }, [search, priorityFilter, statusFilter]);

  useEffect(() => {
    // clamp current page if filtered length changes
    if (currentPage > totalPages) setCurrentPage(totalPages);
  }, [currentPage, totalPages]);

  const startIndex = filteredCases.length === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1;
  const endIndex = Math.min(filteredCases.length, currentPage * PAGE_SIZE);
  const paginatedCases = filteredCases.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  function applyCardFilter(card: string) {
    if (card === "high") setPriorityFilter("high");
    if (card === "pending") setStatusFilter("pending_review");
    if (card === "assigned") { setPriorityFilter("all"); setStatusFilter("all"); }
  }

  const getPriorityColor = (p?: string) => {
    const val = (p || "").toString().toLowerCase();
    if (val === "high") return "bg-red-100 text-red-700 dark:bg-red-900/40";
    if (val === "medium") return "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/40";
    if (val === "low") return "bg-green-100 text-green-700 dark:bg-green-900/40";
    return "bg-gray-100 text-gray-700 dark:bg-gray-800/40";
  };

  return (
    <div className="h-screen flex flex-col relative text-gray-900 dark:text-gray-100">
      {/* Background split: 20% blue top, 80% gray bottom */}
      <div className="absolute inset-0 -z-10">
        <div className="h-[30%] bg-[#09214f]" />
        <div className="h-[70%] bg-[#f6f6f6]" />
      </div>
      <div className="flex-1 overflow-auto">
        <header data-section="header" className="w-full bg-white text-gray-900 dark:bg-gray-900 dark:text-gray-100">
          <div className="relative w-full px-6 py-3">
            {/* Left + Right aligned inside a full-width row with padding */}
            <div className="flex items-center justify-between w-full">
              <div className="flex items-center gap-4">
                <div className="w-10 h-10 rounded-lg bg-white flex items-center justify-center text-gray-900 dark:bg-white/10 dark:text-gray-100">
                  <svg className="w-full h-full" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                    <text x="50" y="50" textAnchor="middle" dominantBaseline="middle" fontWeight="700" fontSize="48" fontFamily="Inter, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial" fill="currentColor">FA</text>
                  </svg>
                </div>
                <div className="hidden sm:block">
                  <div className="text-lg font-semibold">Fraud Analyst Copilot</div>
                  <div className="text-xs opacity-80">Analyst Workspace</div>
                </div>
              </div>

              <div className="flex items-center gap-4">
                {currentUser && Array.isArray(currentUser.roles) && currentUser.roles.includes('admin') && (
                  <button onClick={() => { router.push('/admin'); }} className="hidden sm:inline-block px-3 py-1 rounded bg-white text-gray-900 dark:bg-white/10 dark:text-gray-100">Admin</button>
                )}

                <div className="relative">
                  <button
                    aria-label="User menu"
                    aria-haspopup="true"
                    aria-expanded={showUserMenu}
                    onClick={() => setShowUserMenu((s) => !s)}
                    className="w-10 h-10 rounded-full bg-[#09214f] text-white flex items-center justify-center font-medium dark:bg-[#09214f] dark:text-white"
                  >
                    U
                  </button>
                  {showUserMenu && (
                    <div role="menu" aria-label="User menu" className="absolute right-0 mt-2 w-40 bg-white dark:bg-gray-800 rounded-md shadow-lg ring-1 ring-black ring-opacity-5 z-20">
                      <button role="menuitem" onClick={() => { toggleDarkMode(); setShowUserMenu(false); }} className="w-full text-left px-3 py-2 text-sm text-gray-700 dark:text-gray-100 hover:bg-gray-100 dark:hover:bg-gray-700">Dark theme</button>
                      <button role="menuitem" onClick={() => { setShowUserMenu(false); doLogout(); }} className="w-full text-left px-3 py-2 text-sm text-red-600 hover:bg-gray-100 dark:hover:bg-gray-700">Logout</button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Search centered relative to the viewport (header is full-width). Constrain max width so it doesn't stretch too wide. */}
            <div className="absolute left-1/2 top-1/2 transform -translate-x-1/2 -translate-y-1/2 w-full px-4 pointer-events-none">
              <div className="mx-auto w-full max-w-3xl">
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search alerts, account, or merchant..."
                  className="w-full rounded-full px-4 py-3 bg-white text-gray-900 placeholder-gray-500 shadow-md focus:outline-none dark:bg-gray-800 dark:text-gray-100 dark:placeholder-gray-400 pointer-events-auto"
                />
              </div>
            </div>
          </div>
        </header>

  <main className="p-10 mt-6 sm:mt-8 md:mt-12">
          <div className="max-w-7xl mx-auto">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 items-start">
              <div className="sm:col-span-2 flex flex-col gap-6">
                {/* KPIs as direct children of the left column */}
                <div data-section="kpi-cards" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <button onClick={() => applyCardFilter('assigned')} className="p-4 rounded-2xl bg-white shadow-sm hover:shadow-md transform hover:-translate-y-0.5 transition-all text-left flex items-center gap-3 dark:bg-gray-800/80 cursor-pointer border border-transparent hover:border-slate-200 dark:border-gray-700 dark:border-opacity-40 dark:hover:border-gray-600">
                    <div className="w-10 h-10 rounded-lg bg-blue-50 flex items-center justify-center text-blue-600 dark:bg-blue-900/30">📥</div>
                    <div>
                      <div className="kpi-label">Alerts Assigned</div>
                      <div className="kpi-number mt-1">{totalAssigned}</div>
                    </div>
                  </button>

                  <button onClick={() => applyCardFilter('high')} className="p-4 rounded-2xl bg-white shadow-sm hover:shadow-md transform hover:-translate-y-0.5 transition-all text-left flex items-center gap-3 dark:bg-gray-800/80 cursor-pointer border border-transparent hover:border-slate-200 dark:border-gray-700 dark:border-opacity-40 dark:hover:border-gray-600">
                    <div className="w-10 h-10 rounded-lg bg-red-50 flex items-center justify-center text-red-600 dark:bg-red-900/30">🔥</div>
                    <div>
                      <div className="kpi-label text-red-600">High Priority</div>
                      <div className="kpi-number mt-1 text-red-600">{highPriority}</div>
                    </div>
                  </button>

                  <button onClick={() => applyCardFilter('pending')} className="p-4 rounded-2xl bg-white shadow-sm hover:shadow-md transform hover:-translate-y-0.5 transition-all text-left flex items-center gap-3 dark:bg-gray-800/80 cursor-pointer border border-transparent hover:border-slate-200 dark:border-gray-700 dark:border-opacity-40 dark:hover:border-gray-600">
                    <div className="w-10 h-10 rounded-lg bg-yellow-50 flex items-center justify-center text-yellow-600 dark:bg-yellow-900/30">⏳</div>
                    <div>
                      <div className="kpi-label">Pending Actions</div>
                      <div className="kpi-number mt-1">{pendingActions}</div>
                    </div>
                  </button>

                  <button className="p-4 rounded-2xl bg-white shadow-sm hover:shadow-md transform hover:-translate-y-0.5 transition-all text-left flex items-center gap-3 dark:bg-gray-800/80 cursor-pointer border border-transparent hover:border-slate-200 dark:border-gray-700 dark:border-opacity-40 dark:hover:border-gray-600">
                    <div className="w-10 h-10 rounded-lg bg-green-50 flex items-center justify-center text-green-600 dark:bg-green-900/30">✅</div>
                    <div>
                      <div className="kpi-label">Closed This Week</div>
                      <div className="kpi-number mt-1">{closedThisWeek}</div>
                    </div>
                  </button>
                </div>

  <div data-section="alerts-card" className="rounded-2xl bg-white dark:bg-gray-800/80 p-6 shadow-sm border border-gray-100/50 dark:border-gray-700 w-full max-w-4xl mx-auto">
                    <div data-section="filters" className="flex flex-col sm:flex-row items-start sm:items-center gap-3 mb-4">
                      <div className="flex items-center gap-2 w-full sm:w-auto">
                        <div>
                          <PrioritySelect value={priorityFilter} onChange={(v) => setPriorityFilter(v)} />
                        </div>

                        <div>
                          <StatusSelect value={(statusFilter as any) || "all"} onChange={(v) => setStatusFilter(v)} />
                        </div>
                      </div>
                      <div className="ml-auto text-sm text-gray-500">Showing <span className="font-medium text-gray-700 dark:text-gray-200">{startIndex}-{endIndex}</span> of {filteredCases.length}</div>
                    </div>

                    <div className="mt-4">
                      {loading ? (
                        <div className="p-6 bg-white rounded-lg border dark:bg-gray-800 dark:text-gray-200 dark:border-gray-800">Loading...</div>
                      ) : filteredCases.length === 0 ? (
                        <div className="p-6 bg-white rounded-lg border text-gray-600 dark:bg-gray-800 dark:text-gray-200 dark:border-gray-800">No alerts match your filters.</div>
                      ) : (
                        <>
                        <div data-section="alerts-table" className="overflow-x-auto rounded-lg border dark:border-gray-800">
                          <table className="w-full table-auto">
                            <thead className="bg-gray-50 dark:bg-gray-800/40">
                              <tr>
                                <th className="text-left px-4 py-3 control-label">Alert ID</th>
                                <th className="text-left px-4 py-3 control-label">Merchent</th>
                                <th className="text-left px-4 py-3 control-label">Priority</th>
                                <th className="text-left px-4 py-3 control-label">Status</th>
                                <th className="text-left px-4 py-3 control-label">Assigned</th>
                                <th className="px-4 py-3 control-label text-right w-20">Open in Copilot</th>
                              </tr>
                            </thead>
                            <tbody>
                              {paginatedCases.map((c: CaseType) => (
                                <tr key={c.alert_id} className="border-t border-gray-100 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-800">
                                  <td className="px-4 py-4 align-middle">{c.alert_id}</td>
                                  <td className="px-4 py-4 align-middle body-text text-gray-600 dark:text-gray-300">{c.customer_name || c.merchant || '—'}</td>
                                  <td className="px-4 py-4 align-middle">
                                    <span className={`${getPriorityColor(c.priority || c.severity)} inline-block px-3 py-1 rounded-full text-sm font-medium`}>{(c.priority || c.severity || '—').toString()}</span>
                                  </td>
                                  <td className="px-4 py-4 align-middle body-text">{c.status || 'open'}</td>
                                  <td className="px-4 py-4 align-middle control-label">{c.assigned_at ? new Date(c.assigned_at).toLocaleDateString() : '—'}</td>
                                  <td className="px-4 py-4 align-middle text-right">
                                    <a
                                      href={`/?alert=${encodeURIComponent(c.alert_id)}`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      title="Open in Copilot"
                                      aria-label="Open in Copilot"
                                      className="inline-flex items-center justify-center rounded-full p-2 hover:bg-gray-100 dark:hover:bg-gray-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 dark:focus-visible:ring-blue-600"
                                    >
                                      <span className="sr-only">Open in Copilot</span>
                                      <ArrowUpRight className="w-4 h-4 text-gray-700 dark:text-gray-100" />
                                    </a>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>

                        {/* Pagination controls */}
                        <div data-section="pagination" className="mt-3 flex items-center justify-between">
                          <div className="text-sm text-gray-600 dark:text-gray-300">Page <span className="font-medium">{currentPage}</span> of <span className="font-medium">{totalPages}</span></div>
                          <div className="flex items-center gap-2">
                            <button onClick={() => setCurrentPage((p) => Math.max(1, p - 1))} disabled={currentPage === 1} className="px-3 py-1 rounded border bg-white dark:bg-gray-800 disabled:opacity-50">Prev</button>
                            {Array.from({ length: totalPages }).map((_, i) => (
                              <button key={i} onClick={() => setCurrentPage(i + 1)} className={`px-3 py-1 rounded ${currentPage === i + 1 ? 'bg-gray-200 dark:bg-gray-700' : 'bg-white dark:bg-gray-800'} border`}>{i + 1}</button>
                            ))}
                            <button onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages} className="px-3 py-1 rounded border bg-white dark:bg-gray-800 disabled:opacity-50">Next</button>
                          </div>
                        </div>
                        </>
                      )}
                    </div>
                </div>
              </div>

              <div className="sm:col-span-1 flex flex-col gap-4">
                <div data-section="ai-insights" className="p-4 rounded-2xl bg-white shadow-sm hover:shadow-md transform hover:-translate-y-0.5 transition-all dark:bg-gray-800/80 cursor-pointer border border-transparent hover:border-slate-200 dark:border-gray-700 dark:border-opacity-40 dark:hover:border-gray-600 sticky top-6">
                  <h3 className="font-semibold mb-2">AI Insights</h3>
                  <ul className="space-y-2 text-sm text-gray-700 dark:text-gray-300">
                    <li>3 cases flagged with unusual transaction patterns</li>
                    <li>2 accounts show suspicious velocity</li>
                    <li>Copilot suggests reviewing high-value refunds first</li>
                  </ul>
                </div>
                <div data-section="notifications" className="p-4 rounded-2xl bg-white shadow-sm hover:shadow-md transform hover:-translate-y-0.5 transition-all dark:bg-gray-800/80 cursor-pointer border border-transparent hover:border-slate-200 dark:border-gray-700 dark:border-opacity-40 dark:hover:border-gray-600 sticky top-40">
                  <h3 className="font-semibold mb-2">Notifications</h3>
                  <div className="text-sm text-gray-600 dark:text-gray-300">No new system alerts</div>
                </div>
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
