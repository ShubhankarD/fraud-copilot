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
type UserRow = { id: number; email: string; name?: string; roles?: string[] };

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
    return users.filter((u) => {
      const display = ((u.name && u.name.trim()) ? u.name : (u.email || '')).toLowerCase();
      // also consider email local-part
      const local = (u.email || '').split('@')[0].toLowerCase();
      return display.includes(q) || local.includes(q) || String(u.id).startsWith(q);
    });
  }, [users, query]);

  function displayNameFor(u: UserRow) {
    if (u.name && u.name.trim()) return u.name;
    const email = u.email || '';
    const local = email.split('@')[0] || email;
    const parts = local.split(/[._\- ]+/).filter(Boolean);
    if (parts.length === 0) return email;
    const titled = parts.map(p => p.length ? (p[0].toUpperCase() + p.slice(1)) : p).join(' ');
    return titled || email;
  }

  function initialsFor(u: UserRow) {
    const name = displayNameFor(u) || (u.email || 'U');
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      const first = (parts[0][0] ?? '').toUpperCase();
      const last = (parts[parts.length - 1][0] ?? '').toUpperCase();
      return (first + last).slice(0,2) || 'U';
    }
    const w = parts[0] || name;
    const a = (w[0] ?? '').toUpperCase();
    const b = (w[1] ?? '').toUpperCase();
    return ((a + b) || 'U').slice(0,2);
  }

  function assignedName(assigned?: unknown) {
    if (assigned == null) return '-';
    // coerce to string for safe operations (handles numbers or other types)
    const assignedStr = typeof assigned === 'string' ? assigned : String(assigned);

    // Try to find a user by email or id
    const byUser = users.find((u) => u.email === assignedStr || String(u.id) === assignedStr);
    if (byUser) return displayNameFor(byUser);

    // If it's an email, derive a friendly name from local-part
    if (assignedStr.includes('@')) {
      const local = assignedStr.split('@')[0] || assignedStr;
      const parts = local.split(/[._\- ]+/).filter(Boolean);
      if (parts.length === 0) return assignedStr;
      return parts.map(p => p.length ? (p[0].toUpperCase() + p.slice(1)) : p).join(' ');
    }

    // Fallback to the coerced assigned string
    return assignedStr;
  }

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
  setMessage(`Assigned ${ids.length} alerts to ${chosenUser ? (chosenUser.name ?? chosenUser.email) : 'user'}`);
      const cs = await api("/cases?limit=500"); setCases(cs || []);
      setSelectedCases(new Set());
    } catch (err: unknown) {
      console.error(err);
      setMessage(String((err as { message?: string })?.message || String(err)));
    } finally {
      setLoading(false);
    }
  }

  // resizer state: left pane width as percent
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const startXRef = React.useRef<number>(0);
  const startLeftPxRef = React.useRef<number>(0);
  const [leftPct, setLeftPct] = useState<number>(66);

  const onPointerMove = React.useCallback((ev: PointerEvent) => {
    const container = containerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const delta = ev.clientX - startXRef.current;
    const newLeftPx = Math.max(0, startLeftPxRef.current + delta);
    const newPct = (newLeftPx / rect.width) * 100;
    const bounded = Math.min(90, Math.max(20, newPct));
    setLeftPct(bounded);
  }, []);

  const onPointerUp = React.useCallback(() => {
    document.removeEventListener('pointermove', onPointerMove);
    document.removeEventListener('pointerup', onPointerUp);
  }, [onPointerMove]);

  const onDividerPointerDown = React.useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const container = containerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    startXRef.current = e.clientX;
    startLeftPxRef.current = (leftPct / 100) * rect.width;
    // attach document listeners
    document.addEventListener('pointermove', onPointerMove);
    document.addEventListener('pointerup', onPointerUp);
    // prevent text selection while dragging
    (e.target as Element).setPointerCapture?.(e.pointerId);
  }, [leftPct, onPointerMove, onPointerUp]);

  return (
    <div ref={containerRef} className="flex w-full h-full" style={{ gap: '1rem' }}>
      <div className="" style={{ width: `${leftPct}%`, minWidth: '20%' }}>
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
                    <td className="py-1">{assignedName(c.assigned_to)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* subtle divider: tiny hit area with a three-dot handle that reveals on hover */}
      <div
        role="separator"
        aria-orientation="vertical"
        onPointerDown={onDividerPointerDown}
        className="w-3 cursor-col-resize flex items-center justify-center group"
        title="Drag to resize"
      >
        <div className="flex flex-col items-center space-y-1">
          <span className="block h-1 w-1 rounded-full bg-gray-400 dark:bg-gray-600 opacity-30 group-hover:opacity-90 transition-opacity duration-150" />
          <span className="block h-1 w-1 rounded-full bg-gray-400 dark:bg-gray-600 opacity-30 group-hover:opacity-90 transition-opacity duration-150" />
          <span className="block h-1 w-1 rounded-full bg-gray-400 dark:bg-gray-600 opacity-30 group-hover:opacity-90 transition-opacity duration-150" />
        </div>
      </div>

      <div className="flex-1" style={{ minWidth: '20%' }}>
        <div className="mb-2">Assign to user</div>
        <input className="w-full mb-2 px-2 py-1 border rounded" placeholder="Search user by email or id" value={query} onChange={(e) => setQuery(e.target.value)} />
        <div className="h-[48vh] overflow-auto border rounded bg-white p-2">
          {filteredUsers.map((u) => (
            <div key={u.id} className={`p-2 cursor-pointer rounded flex items-center ${chosenUser?.id === u.id ? 'bg-blue-50 border-l-4 border-blue-400' : ''}`} onClick={() => setChosenUser(u)}>
              <div className="w-8 h-8 rounded-full bg-[#09214f] text-white flex items-center justify-center font-medium mr-3 flex-shrink-0" aria-hidden>
                {initialsFor(u)}
              </div>
              <div className="min-w-0">
                <div className="text-sm font-medium truncate">{displayNameFor(u)}</div>
                <div className="text-xs text-gray-500 truncate">{u.email}</div>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-3">
          <button
            className="px-4 py-2 bg-blue-600 text-white rounded disabled:opacity-50"
            disabled={loading}
            onClick={assignSelected}
          >
            {loading ? 'Assigning…' : (chosenUser ? `Assign to ${displayNameFor(chosenUser)}` : 'Assign Selected')}
          </button>
        </div>

        {message && <div className="mt-3 text-sm text-gray-700">{message}</div>}
      </div>
    </div>
  );
}
