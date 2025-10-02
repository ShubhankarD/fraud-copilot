'use client';

import React, { useEffect, useRef, useState } from 'react';
import ProportionalSplit from '../../components/ProportionalSplit';
import Sidebar from '../../components/Sidebar';
import CaseSnapshot from '../../components/CaseSnapshot';
import ChatWindow, { ChatWindowHandle } from '../../components/ChatWindow';
import { CaseRow, Provider, Task, Message } from '../../lib/types';
import { useRequireAuth } from '@/lib/useRequireAuth';
import { logout as apiLogout, me as apiMe } from '@/lib/auth';
import { useRouter, useSearchParams } from 'next/navigation';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE || 'http://localhost:8001';

export default function Page() {
  const ready = useRequireAuth();
  const router = useRouter();
  // If not authed, don't render
  if (!ready) return null;
  return <AppShell />;
}

function AppShell() {
  const [cases, setCases] = useState<CaseRow[]>([]);
  const [selected, setSelected] = useState<CaseRow | undefined>(undefined);
  const searchParams = useSearchParams();

  // KPI helpers (reuse same normalization logic as dashboard)
  const normalizeStatus = (s?: string): 'open' | 'pending_review' | 'closed' | 'unknown' => {
    const raw = (s || '').toString().toLowerCase().trim();
    if (!raw) return 'open';
    if (raw.includes('closed') || raw.includes('resolved') || raw.includes('complete')) return 'closed';
    if (raw.includes('pending') || raw.includes('review') || raw.includes('in_review') || raw.includes('under review') || raw.includes('under_review')) return 'pending_review';
    if (raw.includes('open') || raw.includes('new') || raw.includes('active')) return 'open';
    return 'unknown';
  };

  const totalAssigned = cases.length;
  const highPriority = cases.filter((c) => (c.priority || '').toString().toLowerCase() === 'high').length;
  // Pending actions: use fraud_score threshold as a proxy for items needing review
  const pendingActions = cases.filter((c) => (c.fraud_score || 0) >= 75).length;
  // Closed this week: use prior_disputes>0 as a lightweight proxy (adjust as needed)
  const closedThisWeek = cases.filter((c) => (c.prior_disputes || 0) > 0).length;

  const [provider, setProvider] = useState<Provider>('ollama');
  const [model, setModel] = useState<string>('llama3:8b');
  const [streaming, setStreaming] = useState<boolean>(true);

  const [chats, setChats] = useState<Record<string, Message[]>>({});
  const chatRef = useRef<ChatWindowHandle>(null);

  useEffect(() => {
    if (provider === 'openai') {
      setModel((m) => m?.trim() || 'gpt-4o-mini');
      setStreaming(true);
    } else if (provider === 'ollama') {
      setModel((m) => m?.trim() || 'llama3:8b');
      setStreaming(true);
    } else {
      setModel('');
      setStreaming(false);
    }
  }, [provider]);

  useEffect(() => {
    fetch(`${API_BASE}/cases/my`, { credentials: 'include' })
      .then((r) => r.json())
      .then(setCases)
      .catch(() => { });
    fetch(`${API_BASE}/auth/my-cases-count`, { credentials: 'include' })
      .then((r) => r.json())
      .then(() => { })
      .catch(() => {});
  }, []);

  // Auto-select based on query params (e.g., from dashboard click)
  useEffect(() => {
    const alertParam = searchParams.get('alert');
    const q = searchParams.get('q') || '';
    if (alertParam && cases && cases.length > 0) {
      const found = cases.find(c => (c.alert_id || c.case_id) === alertParam);
      if (found) setSelected(found);
    }
    // if no alert param but a query present we don't auto-select
  }, [searchParams, cases]);

  const activeCaseId = selected?.alert_id || selected?.case_id;
  const activeMessages: Message[] = activeCaseId ? chats[activeCaseId] ?? [] : [];
  const setActiveMessages: React.Dispatch<React.SetStateAction<Message[]>> = (update) => {
    if (!activeCaseId) return;
    setChats((prev) => {
      const current = prev[activeCaseId] ?? [];
      const next = typeof update === 'function' ? (update as (m: Message[]) => Message[])(current) : update;
      return { ...prev, [activeCaseId]: next };
    });
  };

  const toggleDarkMode = () => document.documentElement.classList.toggle('dark');
  const [currentUser, setCurrentUser] = useState<{ id: number; email: string; roles?: string[] } | null>(null);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const u = await apiMe();
        if (mounted) setCurrentUser(u);
      } catch (e) { if (mounted) setCurrentUser(null); }
    })();
    return () => { mounted = false; };
  }, []);

  const doLogout = async () => { await apiLogout(); window.location.href = '/login'; };

  return (
    <div className="h-screen flex flex-col bg-gradient-to-tr from-gray-50 via-gray-100 to-gray-200 text-gray-900 dark:bg-gray-900 dark:text-gray-100">
      <header className="flex items-center justify-between px-4 py-2 border-b bg-white dark:bg-gray-800 dark:border-gray-700 shadow-sm">
        <h1 className="text-xl font-bold bg-gradient-to-r from-blue-500 via-purple-500 to-pink-500 bg-clip-text text-transparent">Fraud Analyst Copilot</h1>
        <div className="flex items-center gap-2">
          {currentUser && Array.isArray(currentUser.roles) && currentUser.roles.includes('admin') && (
            <button onClick={() => { window.location.href = '/admin'; }} className="px-3 py-1.5 text-sm rounded border bg-white text-gray-700 hover:bg-gray-100 dark:bg-gray-700 dark:text-gray-200 dark:border-gray-600 dark:hover:bg-gray-600">Admin</button>
          )}
          {currentUser && (
            <button onClick={() => { window.location.href = '/dashboard'; }} className="px-3 py-1.5 text-sm rounded border bg-white text-gray-700 hover:bg-gray-100 dark:bg-gray-700 dark:text-gray-200 dark:border-gray-600 dark:hover:bg-gray-600">Dashboard</button>
          )}
          <div className="text-sm text-gray-600 mr-2">Assigned alerts: {cases.length}</div>
          <button onClick={toggleDarkMode} className="px-3 py-1.5 text-sm rounded border bg-white text-gray-700 hover:bg-gray-100 dark:bg-gray-700 dark:text-gray-200 dark:border-gray-600 dark:hover:bg-gray-600">Toggle Dark Mode</button>
          <button onClick={doLogout} className="px-3 py-1.5 text-sm rounded border bg-white text-gray-700 hover:bg-gray-100 dark:bg-gray-700 dark:text-gray-200 dark:border-gray-600 dark:hover:bg-gray-600">Logout</button>
        </div>
      </header>

      <div className="flex-1 min-h-0 p-4 pb-0 overflow-hidden">
        {/* KPI row (top of page) */}
        <div className="max-w-7xl mx-auto mb-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-4 rounded-2xl bg-white shadow-sm flex items-center gap-3 dark:bg-gray-800/80">
              <div className="w-10 h-10 rounded-lg bg-blue-100 flex items-center justify-center text-blue-700">📥</div>
              <div>
                <div className="text-xs">Alerts Assigned</div>
                <div className="text-lg font-semibold">{totalAssigned}</div>
              </div>
            </div>
            <div className="p-4 rounded-2xl bg-white shadow-sm flex items-center gap-3 dark:bg-gray-800/80">
              <div className="w-10 h-10 rounded-lg bg-rose-100 flex items-center justify-center text-rose-700">🔥</div>
              <div>
                <div className="text-xs">High Priority</div>
                <div className="text-lg font-semibold text-rose-700">{highPriority}</div>
              </div>
            </div>
            <div className="p-4 rounded-2xl bg-white shadow-sm flex items-center gap-3 dark:bg-gray-800/80">
              <div className="w-10 h-10 rounded-lg bg-amber-200 flex items-center justify-center text-amber-800">⏳</div>
              <div>
                <div className="text-xs">Pending Actions</div>
                <div className="text-lg font-semibold text-amber-800">{pendingActions}</div>
              </div>
            </div>
            <div className="p-4 rounded-2xl bg-white shadow-sm flex items-center gap-3 dark:bg-gray-800/80">
              <div className="w-10 h-10 rounded-lg bg-emerald-100 flex items-center justify-center text-emerald-800">✅</div>
              <div>
                <div className="text-xs">Closed This Week</div>
                <div className="text-lg font-semibold text-emerald-800">{closedThisWeek}</div>
              </div>
            </div>
          </div>
        </div>

        <ProportionalSplit
          sizes={[24, 52, 24]}
          minLeftPct={14}
          minRightPct={14}
          minMainPct={36}
          gutter={6}
          left={<div className="h-full min-h-0 overflow-y-auto overflow-x-hidden rounded"><Sidebar cases={cases} selectedCase={selected} onSelectCase={setSelected} provider={provider} setProvider={setProvider} model={model} setModel={setModel} streaming={streaming} setStreaming={setStreaming} onQuickAction={(task: Task) => chatRef.current?.runTask(task)} currentUser={currentUser} initialFilter={searchParams.get('q') || ''} /></div>}
          center={<div className="h-full min-h-0 overflow-hidden rounded flex flex-col pb-4"><ChatWindow ref={chatRef} selectedCase={selected} provider={provider} model={model} streaming={streaming} messages={activeMessages} onMessagesChange={setActiveMessages} title={selected ? `${selected.alert_id || selected.case_id} • ${selected.merchant}` : 'No alert selected'} /></div>}
          right={<div className="h-full min-h-0 overflow-hidden rounded"><CaseSnapshot row={selected} /></div>}
        />
      </div>
    </div>
  );
}
