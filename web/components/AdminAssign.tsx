"use client";

import React, { useEffect, useMemo, useState } from "react";
import { api } from "../lib/api";

interface CaseRow {
  alert_id?: string;
  case_id?: string;
  merchant?: string;
  amount_usd?: number | string;
  priority?: string;
  assigned_to?: string;
}
type UserRow = { id: number; email: string; roles?: string[] };

export default function AdminAssign() {
  const [cases, setCases] = useState<CaseRow[]>([]);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [selectedCases, setSelectedCases] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState("");
  const [chosenUser, setChosenUser] = useState<UserRow | null>(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const cs = await api("/cases?limit=500");
        setCases(cs || []);
      } catch (e) {
        console.error(e);
        setMessage("Failed loading alerts");
      }
      try {
        const us = await api("/admin/users");
        const nonAdmins = (us || []).filter((u: UserRow) => !(Array.isArray(u.roles) && u.roles.includes("admin")));
        setUsers(nonAdmins);
      } catch (e) {
        console.error(e);
        setMessage("Failed loading users (ensure you're an admin)");
      }
    })();

    const onRefreshed = (ev: Event) => {
      try {
        const det = (ev as CustomEvent).detail as CaseRow[];
        if (Array.isArray(det)) setCases(det);
      } catch (e) {
        console.error('Failed applying refreshed cases from event', e);
      }
    };
    window.addEventListener('alerts:refreshed', onRefreshed as EventListener);
    return () => window.removeEventListener('alerts:refreshed', onRefreshed as EventListener);
  }, []);

  const filteredUsers = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return users;
    return users.filter((u) => (u.email || "").toLowerCase().includes(q) || String(u.id).startsWith(q));
  }, [users, query]);

  function toggleCase(caseId: string) {
    setSelectedCases((s) => {
      const next = new Set(s);
      if (next.has(caseId)) next.delete(caseId); else next.add(caseId);
      return next;
    });
  }

  async function assignSelected() {
    if (!chosenUser) { setMessage("Choose a user first"); return; }
    if (selectedCases.size === 0) { setMessage("Select one or more alerts"); return; }
    setLoading(true);
    setMessage(null);
    try {
      const ids = Array.from(selectedCases);
      for (const cid of ids) {
        await api(`/admin/cases/${encodeURIComponent(cid)}/assign`, { method: "POST", body: JSON.stringify({ user_id: chosenUser.id }) });
      }
      setMessage(`Assigned ${ids.length} alerts to ${chosenUser.email}`);
      const cs = await api("/cases?limit=500"); setCases(cs || []);
      setSelectedCases(new Set());
    } catch (err: unknown) {
      console.error(err);
      setMessage(String((err as { message?: string })?.message || String(err)));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid grid-cols-3 gap-4">
      <div className="col-span-2">
        <div className="mb-2 flex items-center justify-between">
          <div className="body-text text-gray-600">Alerts ({cases.length})</div>
          <div>
            <button
              className="px-3 py-1.5 text-sm rounded border bg-white text-gray-700 hover:bg-gray-100 dark:bg-gray-700 dark:text-gray-200 dark:border-gray-600 dark:hover:bg-gray-600 mr-2"
              onClick={() => setSelectedCases(new Set(cases.map((c) => String(c.alert_id ?? c.case_id ?? ''))))}
            >
              Select All
            </button>
            <button
              className="px-3 py-1.5 text-sm rounded border bg-white text-gray-700 hover:bg-gray-100 dark:bg-gray-700 dark:text-gray-200 dark:border-gray-600 dark:hover:bg-gray-600"
              onClick={() => setSelectedCases(new Set())}
            >
              Clear
            </button>
          </div>
        </div>

        <div className="h-[56vh] overflow-auto border rounded bg-white p-2">
          <table className="w-full text-left">
            <thead>
              <tr className="text-xs text-gray-500">
                <th></th>
                <th className="control-label">Alert ID</th>
                <th className="control-label">Case ID</th>
                <th className="control-label">Merchant</th>
                <th className="control-label">Amount</th>
                <th className="control-label">Priority</th>
                <th className="control-label">Assigned</th>
              </tr>
            </thead>
            <tbody>
              {cases.map((c) => {
                const id = String(c.alert_id ?? c.case_id ?? '');
                return (
                  <tr key={id} className="border-t">
                    <td className="py-1">
                      <input type="checkbox" checked={selectedCases.has(id)} onChange={() => toggleCase(id)} />
                    </td>
                    <td className="py-1">{c.alert_id ?? '-'}</td>
                    <td className="py-1">{c.case_id ?? '-'}</td>
                    <td className="py-1">{c.merchant}</td>
                    <td className="py-1">{c.amount_usd}</td>
                    <td className="py-1">{c.priority ?? "-"}</td>
                    <td className="py-1">{c.assigned_to ?? "-"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="col-span-1">
        <div className="mb-2">Assign to user</div>
        <input className="w-full mb-2 px-2 py-1 border rounded" placeholder="Search user by email or id" value={query} onChange={(e) => setQuery(e.target.value)} />
        <div className="h-[48vh] overflow-auto border rounded bg-white p-2">
          {filteredUsers.map((u) => (
            <div key={u.id} className={`p-2 cursor-pointer rounded ${chosenUser?.id === u.id ? 'bg-blue-50 border-l-4 border-blue-400' : ''}`} onClick={() => setChosenUser(u)}>
              <div className="text-sm font-medium">{u.email}</div>
              <div className="text-xs text-gray-500">id: {u.id} • roles: {(u.roles || []).join(',')}</div>
            </div>
          ))}
        </div>

        <div className="mt-3">
          <button className="px-4 py-2 bg-blue-600 text-white rounded disabled:opacity-50" disabled={loading} onClick={assignSelected}>
            {loading ? 'Assigning…' : 'Assign Selected'}
          </button>
        </div>

        {message && <div className="mt-3 text-sm text-gray-700">{message}</div>}
      </div>
    </div>
  );
}
