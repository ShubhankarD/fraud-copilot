"use client";
import React, { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useRouter } from "next/navigation";
import { me as apiMe, logout as apiLogout } from "@/lib/auth";

export default function DashboardPage() {
  const [cases, setCases] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<{ id: number; email: string; roles?: string[] } | null>(null);
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [priorityFilter, setPriorityFilter] = useState<"all" | "low" | "medium" | "high">("all");
  const [statusFilter, setStatusFilter] = useState<string | "all">("all");

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const data = await api("/cases/my");
        if (mounted) setCases(data || []);
      } catch (e) {
        // redirect to login if unauthenticated
        try {
          router.replace("/login");
        } catch (_) {}
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const u = await apiMe();
        if (mounted) setCurrentUser(u);
      } catch (e) {
        if (mounted) setCurrentUser(null);
      }
    })();
    return () => { mounted = false; };
  }, []);

  const toggleDarkMode = () => document.documentElement.classList.toggle('dark');
  const doLogout = async () => { await apiLogout(); window.location.href = '/login'; };

  // derived metrics
  const totalAssigned = cases.length;
  const highPriority = cases.filter((c) => (c.priority || c.severity || "").toString().toLowerCase() === "high").length;
  const pendingActions = cases.filter((c) => (c.status || "").toString().toLowerCase().includes("pending") || (c.status || "").toString().toLowerCase().includes("review")).length;
  const closedThisWeek = cases.filter((c) => (c.status || "").toString().toLowerCase() === "closed").length; // approximate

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

  function applyCardFilter(card: string) {
    if (card === "high") setPriorityFilter("high");
    if (card === "pending") setStatusFilter("pending_review");
    if (card === "assigned") { setPriorityFilter("all"); setStatusFilter("all"); }
  }

  return (
    <div className="h-screen flex flex-col bg-gradient-to-tr from-gray-50 via-gray-100 to-gray-200 text-gray-900 dark:bg-gradient-to-tr dark:from-gray-900 dark:via-gray-800 dark:to-gray-900 dark:text-gray-100">
      {/* Header Bar (shared) */}
      <header className="flex items-center justify-between px-4 py-2 border-b bg-white dark:bg-gray-800 dark:border-gray-700 shadow-sm">
        <h1 className="text-xl font-bold bg-gradient-to-r from-blue-500 via-purple-500 to-pink-500 bg-clip-text text-transparent">
          Fraud Analyst Copilot
        </h1>
          <div className="flex items-center gap-4">
            {/* global search */}
                <div className="relative">
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search alerts, account, or customer..."
                className="w-72 border rounded-lg px-3 py-2 bg-gray-50 dark:bg-gray-700 dark:text-gray-100 border-gray-300 dark:border-gray-600 focus:outline-none focus:ring-2 focus:ring-blue-300"
              />
              {search && (
                <button onClick={() => setSearch("")} className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 dark:text-gray-300">✕</button>
              )}
            </div>
            <div className="flex items-center gap-2">
            {currentUser && Array.isArray(currentUser.roles) && currentUser.roles.includes('admin') && (
              <button
                onClick={() => { window.location.href = '/admin'; }}
                className="px-3 py-1.5 text-sm rounded border bg-white text-gray-700 hover:bg-gray-100 dark:bg-gray-700 dark:text-gray-200 dark:border-gray-600 dark:hover:bg-gray-600"
              >
                Admin
              </button>
            )}
            {currentUser && (
              <button
                onClick={() => { window.location.href = '/dashboard'; }}
                className="px-3 py-1.5 text-sm rounded border bg-white text-gray-700 hover:bg-gray-100 dark:bg-gray-700 dark:text-gray-200 dark:border-gray-600 dark:hover:bg-gray-600"
              >
                Dashboard
              </button>
            )}
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="text-sm text-gray-600 dark:text-gray-400 mr-2">Assigned cases: {cases.length}</div>
          <button
            onClick={toggleDarkMode}
            className="px-3 py-1.5 text-sm rounded border
                       bg-white text-gray-700 hover:bg-gray-100
                       dark:bg-gray-700 dark:text-gray-200 dark:border-gray-600 dark:hover:bg-gray-600"
          >
            Toggle Dark Mode
          </button>
          <button
            onClick={doLogout}
            className="px-3 py-1.5 text-sm rounded border
                       bg-white text-gray-700 hover:bg-gray-100
                       dark:bg-gray-700 dark:text-gray-200 dark:border-gray-600 dark:hover:bg-gray-600"
          >
            Logout
          </button>
        </div>
      </header>
      <main className="p-6 flex-1 overflow-auto">
        <div className="max-w-7xl mx-auto grid grid-cols-12 gap-6">
          {/* Left/Main: overview + list */}
          <div className="col-span-8">
            {/* Overview cards */}
            <div className="grid grid-cols-4 gap-4 mb-4">
        <button onClick={() => applyCardFilter('assigned')} className="p-4 bg-white dark:bg-gray-800 rounded shadow-sm text-left hover:shadow-md border border-gray-100 dark:border-gray-700">
          <div className="text-sm text-gray-500">Alerts Assigned</div>
                <div className="text-2xl font-bold">{totalAssigned} Active</div>
              </button>
              <button onClick={() => applyCardFilter('high')} className="p-4 bg-white dark:bg-gray-800 rounded shadow-sm text-left hover:shadow-md border border-gray-100 dark:border-gray-700">
                <div className="text-sm text-gray-500">High Priority Alerts</div>
                <div className="text-2xl font-bold text-red-600">{highPriority}</div>
              </button>
              <button onClick={() => applyCardFilter('pending')} className="p-4 bg-white dark:bg-gray-800 rounded shadow-sm text-left hover:shadow-md border border-gray-100 dark:border-gray-700">
                <div className="text-sm text-gray-500">Pending Actions</div>
                <div className="text-2xl font-bold">{pendingActions}</div>
              </button>
              <div className="p-4 bg-white dark:bg-gray-800 rounded shadow-sm text-left border border-gray-100 dark:border-gray-700">
                <div className="text-sm text-gray-500">Closed This Week</div>
                <div className="text-2xl font-bold">{closedThisWeek}</div>
              </div>
            </div>

            {/* Filters + actions */}
            <div className="flex items-center gap-3 mb-3">
        <select value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value as any)} className="border rounded px-2 py-1 bg-white text-gray-900 dark:bg-gray-800 dark:text-gray-100 dark:border-gray-600">
          <option value="all">All priorities</option>
          <option value="low">Low</option>
          <option value="medium">Medium</option>
          <option value="high">High</option>
        </select>
                <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="border rounded px-2 py-1 bg-white text-gray-900 dark:bg-gray-800 dark:text-gray-100 dark:border-gray-600">
                  <option value="all">All statuses</option>
                  <option value="open">Open</option>
                  <option value="pending_review">Pending Review</option>
                  <option value="closed">Closed</option>
                </select>
              <div className="ml-auto text-sm text-gray-500">Showing {filteredCases.length} of {cases.length}</div>
            </div>

            {/* Case list / table */}
            <div className="bg-white dark:bg-gray-800 rounded shadow-sm overflow-hidden border border-gray-100 dark:border-gray-700">
              <table className="w-full text-left">
                <thead className="bg-gray-50 dark:bg-gray-700 border-b dark:border-gray-600">
                  <tr>
                    <th className="px-4 py-3 text-sm">Alert ID</th>
                    <th className="px-4 py-3 text-sm">Priority</th>
                    <th className="px-4 py-3 text-sm">Status</th>
                    <th className="px-4 py-3 text-sm">Assigned Date</th>
                    <th className="px-4 py-3 text-sm">SLA</th>
                    <th className="px-4 py-3 text-sm"></th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr><td colSpan={6} className="p-4 text-gray-500">Loading...</td></tr>
                  ) : filteredCases.length === 0 ? (
                    <tr><td colSpan={6} className="p-4 text-gray-600">No alerts match your filters.</td></tr>
                  ) : (
                    filteredCases.map((c: any) => (
                      <tr key={c.alert_id} className="border-b hover:bg-gray-50 dark:hover:bg-gray-700">
                        <td className="px-4 py-3 align-middle">{c.alert_id}</td>
                        <td className="px-4 py-3 align-middle">{c.priority || c.severity || '—'}</td>
                        <td className="px-4 py-3 align-middle">{c.status || 'open'}</td>
                        <td className="px-4 py-3 align-middle">{c.assigned_at ? new Date(c.assigned_at).toLocaleDateString() : '—'}</td>
                        <td className="px-4 py-3 align-middle">{c.sla_due ? (<span className="text-sm text-red-600">{c.sla_due}</span>) : '—'}</td>
                        <td className="px-4 py-3 align-middle text-right">
                          <button onClick={() => router.push(`/?alert=${encodeURIComponent(c.alert_id)}`)} className="px-3 py-1 rounded border text-sm bg-gray-50 dark:bg-gray-700 hover:bg-gray-100 dark:hover:bg-gray-600">Open with Copilot</button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Right: AI Insights */}
          <aside className="col-span-4">
            <div className="sticky top-6 space-y-4">
              <div className="p-4 bg-white dark:bg-gray-800 dark:text-gray-100 rounded shadow-sm border border-gray-100 dark:border-gray-700">
                <h3 className="font-semibold mb-2">AI Insights</h3>
                <ul className="space-y-2 text-sm text-gray-700 dark:text-gray-300">
                  <li>3 cases flagged with unusual transaction patterns</li>
                  <li>2 accounts show suspicious velocity</li>
                  <li>Copilot suggests reviewing high-value refunds first</li>
                </ul>
              </div>
              <div className="p-4 bg-white dark:bg-gray-800 dark:text-gray-100 rounded shadow-sm border border-gray-100 dark:border-gray-700">
                <h3 className="font-semibold mb-2">Notifications</h3>
                <div className="text-sm text-gray-600 dark:text-gray-300">No new system alerts</div>
              </div>
            </div>
          </aside>

          {/* Footer / quick links */}
          <div className="col-span-12 mt-6 text-sm text-gray-500 dark:text-gray-400">
            <div className="max-w-7xl mx-auto flex justify-between items-center">
              <div>Compliance note: All actions are recorded for audit.</div>
              <div className="flex gap-4">
                <a className="text-blue-600 dark:text-blue-400 hover:underline" href="#">Knowledge Base</a>
                <a className="text-blue-600 dark:text-blue-400 hover:underline" href="#">Help</a>
                <a className="text-blue-600 dark:text-blue-400 hover:underline" href="#">Support</a>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
