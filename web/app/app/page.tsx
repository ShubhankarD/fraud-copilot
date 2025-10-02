'use client';

import React, { useEffect, useRef, useState } from 'react';
import ChatWindow, { ChatWindowHandle } from '../../components/ChatWindow';
import HeaderBar from '../../components/HeaderBar';
import PageLayout from '../../components/PageLayout';
import { CaseRow, Provider, Task, Message } from '../../lib/types';
import QuickActions from '@/components/QuickActions';
import { useRequireAuth } from '@/lib/useRequireAuth';
import { logout as apiLogout, me as apiMe } from '@/lib/auth';
import { useRouter, useSearchParams } from 'next/navigation';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE || 'http://localhost:8001';

export default function Page() {
  const ready = useRequireAuth();
  // If not authed, don't render
  if (!ready) return null;
  return <AppShell />;
}

function AppShell() {
  const [cases, setCases] = useState<CaseRow[]>([]);
  const [selected, setSelected] = useState<CaseRow | undefined>(undefined);
  const searchParams = useSearchParams();
  const autoTaskRef = useRef<{ alert?: string; task?: string } | null>(null);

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

  // Model/provider config (kept but simplified UI controls)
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
    const taskParam = searchParams.get('task') as Task | null;

    // First, prefer explicit URL param if present
    if (alertParam && cases && cases.length > 0) {
      const found = cases.find(c => (c.alert_id || c.case_id) === alertParam);
      if (found) setSelected(found);
    } else {
      // Otherwise, check for a stored navigation intent placed by the dashboard
      try {
        const raw = localStorage.getItem('copilot.openAlert');
        if (raw) {
          const payload = JSON.parse(raw || '{}');
          const alert = payload?.alert;
          // consume the stored intent so the URL remains clean and we don't repeatedly apply it
          localStorage.removeItem('copilot.openAlert');
          if (alert && cases && cases.length > 0) {
            const found = cases.find(c => (c.alert_id || c.case_id) === alert);
            if (found) setSelected(found);
          }
        }
      } catch (e) {
        // ignore JSON / storage errors
      }
    }

    // Auto-run a task if param present and we already have a selected (or just selected) case
    // Delay slightly to allow ChatWindow ref binding. Ensure we only run once per alert+task
    if (taskParam && chatRef.current && (selected || alertParam)) {
      const currentAlert = alertParam || (selected?.alert_id || selected?.case_id || '');
      const last = autoTaskRef.current;
      if (last && last.alert === currentAlert && last.task === taskParam) {
        // already executed for this alert+task
      } else {
        // also check sessionStorage to ensure we don't re-run on repeated mounts
        const sessionKey = `copilot.autoRun:${currentAlert}:${taskParam}`;
        const already = typeof window !== 'undefined' && sessionStorage.getItem(sessionKey);
        if (!already) {
          setTimeout(() => {
            if (chatRef.current) {
              // Debug: log auto-run invocation to help trace duplicate triggers
              try {
                console.info('[auto-run] invoking runTask', { alert: currentAlert, task: taskParam });
              } catch (e) {}
              chatRef.current.runTask(taskParam);
              // record that we ran this task for this alert so we don't repeat
              autoTaskRef.current = { alert: currentAlert, task: taskParam };
              try { sessionStorage.setItem(sessionKey, '1'); } catch (e) {}
              // remove the task param from the URL to avoid re-triggering on future re-renders
              try {
                const u = new URL(window.location.href);
                u.searchParams.delete('task');
                window.history.replaceState({}, '', u.toString());
              } catch (e) {
                // ignore
              }
            }
          }, 300);
        }
      }
    }
  }, [searchParams, cases, selected]);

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

  // Fetch current user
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

  const doLogout = async () => { await apiLogout(); window.location.href = '/login'; };

  const [headerSearch, setHeaderSearch] = useState("");
  const router = useRouter();

  useEffect(() => {
    if (!selected && cases.length > 0) {
      setSelected(prev => prev ?? cases[0]);
    }
  }, [cases, selected]);

  return (
    <PageLayout
      header={
        <HeaderBar
          currentUser={currentUser}
          searchValue={headerSearch}
          onSearchChange={setHeaderSearch}
          onLogoClick={() => window.location.href = '/'}
          onAdminClick={() => window.location.href = '/admin'}
          onToggleDarkMode={toggleDarkMode}
          onLogout={doLogout}
          showSearch={false}
        />
      }
      backgroundVariant="blue-split"
      scrollable={false}
      contentClassName="p-6 md:p-10 overflow-hidden"
    >
      <div className="max-w-7xl mx-auto w-full h-full flex flex-col">
        <div className="grid grid-cols-1 lg:grid-cols-[2fr_1fr] gap-8 h-full min-h-0">
          {/* Left column */}
          <div className="flex flex-col min-h-0">
            {/* KPI Row: case-specific metrics */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-6 flex-shrink-0">
              {/* Fraud Score */}
              <CaseMetricCard
                label="Fraud Score"
                icon="🧪"
                value={selected?.fraud_score != null ? String(selected.fraud_score) : '—'}
                tone={(() => {
                  const fs = selected?.fraud_score;
                  if (fs == null) return 'neutral';
                  if (fs >= 75) return 'high';
                  if (fs >= 40) return 'medium';
                  return 'low';
                })()}
                subtitle={selected?.fraud_score != null ? ((fs:number)=> fs>=75? 'High Risk': fs>=40? 'Elevated':'Low Risk')(selected.fraud_score) : undefined}
              />
              {/* Prior Disputes */}
              <CaseMetricCard
                label="Prior Disputes"
                icon="🗂️"
                value={selected?.prior_disputes != null ? String(selected.prior_disputes) : '—'}
                subtitle={selected?.tenure_days != null ? `Tenure: ${selected.tenure_days}d` : undefined}
                tone={(() => {
                  const pd = selected?.prior_disputes;
                  if (pd == null) return 'neutral';
                  if (pd >= 5) return 'high';
                  if (pd >= 2) return 'medium';
                  return 'low';
                })()}
                title={selected?.prior_disputes != null ? `${selected.prior_disputes} prior disputes` : ''}
              />
              {/* Customer Sector */}
              <CaseMetricCard
                label="Product"
                icon="🛒"
                value={selected?.product || '—'}
                subtitle={selected?.channel ? `Channel: ${selected.channel}` : undefined}
              />
              {/* Dollar Amount */}
              <CaseMetricCard
                label="Amount (USD)"
                icon="💵"
                value={selected?.amount_usd != null ? selected.amount_usd.toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 2 }) : '—'}
                subtitle={selected?.txn_country ? selected.txn_country : undefined}
                tone={selected?.amount_usd != null ? (selected.amount_usd >= 10000 ? 'high' : selected.amount_usd >= 2500 ? 'medium' : 'low') : 'neutral'}
              />
            </div>

            {/* Chat Panel: */}
            <div className="rounded-2xl bg-transparent dark:bg-transparent border border-[#d5dbe9] dark:border-gray-800 px-4 md:px-6 pt-4 md:pt-6 pb-0 flex flex-col flex-1 min-h-0">
                {/* Header: fixed-height row above the ChatWindow so the ChatWindow can remain flex-1 and fill the rest */}
                <div
                  className="relative -mt-1 flex items-center justify-center mb-3 border border-gray-200 dark:border-gray-700 rounded-lg p-2"
                  style={{ background: '#e9e9e980' }}
                >
                  {/* Back button on the left */}
                  <button
                    type="button"
                    onClick={() => router.push('/dashboard')}
                    aria-label="Back to dashboard"
                    className="absolute left-3 top-1/2 -translate-y-1/2 inline-flex items-center gap-1 text-sm text-gray-600 dark:text-gray-300 hover:text-gray-900 focus:outline-none"
                  >
                    <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                      <polyline points="15 18 9 12 15 6" />
                    </svg>
                      <span className="opacity-70 text-[11px] leading-4"></span>
                  </button>
                  <h3 className="text-sm font-semibold text-gray-800 dark:text-gray-100">
                    {selected ? `Copilot Chat - ${selected.alert_id || selected.case_id}` : 'Copilot Chat'}
                  </h3>
                </div>
        <div className="flex-1 min-h-0 flex">
                  <ChatWindow
                  ref={chatRef}
                  selectedCase={selected}
                  provider={provider}
                  model={model}
                  streaming={streaming}
                  messages={activeMessages}
                  onMessagesChange={setActiveMessages}
                  onProviderChange={(p) => setProvider(p)}
                  onModelChange={(m) => setModel(m)}
                  title={selected ? `${selected.alert_id || selected.case_id}` : 'Conversation'}
                  onReady={() => {
                    try {
                      const alertParam = searchParams.get('alert');
                      const taskKey = 'summarize';
                      const currentAlert = alertParam || (selected?.alert_id || selected?.case_id || '');
                      if (!currentAlert) return;
                      const sessionKey = `copilot.autoRun:${currentAlert}:${taskKey}`;
                      const already = typeof window !== 'undefined' && sessionStorage.getItem(sessionKey);
                      if (!already) {
                        // small delay to ensure everything else has settled
                        setTimeout(() => {
                          console.info('[onReady] triggering summarize for', currentAlert);
                          chatRef.current?.runTask(taskKey as Task);
                          try { sessionStorage.setItem(sessionKey, '1'); } catch (e) {}
                        }, 250);
                      }
                    } catch (e) {
                      // ignore errors
                    }
                  }}
                />
              </div>
            </div>
          </div>

          {/* Right column: Quick Actions */}
          <div className="flex flex-col min-h-0">
            <div className="p-4 rounded-2xl bg-white shadow-sm dark:bg-gray-800/80 border border-gray-200 dark:border-gray-700 flex-shrink-0">
              <h3 className="font-semibold mb-3 text-gray-800 dark:text-gray-100">Quick Actions</h3>
              <QuickActions onRun={(task) => {
                if (!selected && cases.length > 0) {
                  setSelected(cases[0]);
                  setTimeout(() => chatRef.current?.runTask(task), 200);
                  return;
                }
                chatRef.current?.runTask(task);
              }} />
            </div>
            {/* Spacer / potential future panels */}
            <div className="mt-4 overflow-auto hidden lg:block rounded-2xl border border-dashed border-gray-300 dark:border-gray-700 text-xs text-gray-500 dark:text-gray-400 p-3 flex-1">
              {/* Reserved space for future insights side panels */}
              <div className="opacity-60">Side panel space</div>
            </div>
          </div>
        </div>
      </div>
    </PageLayout>
  );
}

// Lightweight metric card component (local to this page)
type MetricTone = 'high' | 'medium' | 'low' | 'neutral';
function CaseMetricCard({
  label,
  value,
  icon,
  subtitle,
  tone = 'neutral',
  title,
}: {
  label: string;
  value: string;
  icon: string;
  subtitle?: string;
  tone?: MetricTone;
  title?: string;
}) {
  const toneClasses: Record<MetricTone, string> = {
    high: 'bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300',
    medium: 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300',
    low: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300',
    neutral: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300',
  };
  // Dynamic font scaling thresholds by character length
  const len = value ? value.length : 0;
  let sizeClass = 'text-lg';
  if (len > 28) sizeClass = 'text-xs';
  else if (len > 22) sizeClass = 'text-sm';
  else if (len > 16) sizeClass = 'text-base';
  // Keep single line but shrink; if still overflows, allow fade with truncate
  return (
    <div className="p-4 rounded-2xl bg-white shadow-sm flex items-center gap-3 dark:bg-gray-800/80" title={title || value}>
      <div className={`w-10 h-10 rounded-lg flex items-center justify-center text-lg font-medium ${toneClasses[tone]}`}>{icon}</div>
      <div className="min-w-0 flex-1">
        <div className="text-[11px] uppercase tracking-wide text-gray-500 dark:text-gray-400">{label}</div>
        <div className={`font-semibold leading-snug ${sizeClass} truncate`}>{value}</div>
        {subtitle && <div className="text-[11px] mt-0.5 text-gray-500 dark:text-gray-400 truncate">{subtitle}</div>}
      </div>
    </div>
  );
}
