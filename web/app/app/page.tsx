 'use client';

import React, { useEffect, useRef, useState, useMemo } from 'react';
import MaterialIcon, { ICON_KEYS } from '@/components/MaterialIcon';
import IconBadge from '@/components/IconBadge';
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

  // --- Data-driven fraud score risk tiers (percentile-based) ---
  const fraudScores = useMemo(() => (
    cases.map(c => c.fraud_score).filter((v): v is number => typeof v === 'number' && !isNaN(v))
  ), [cases]);

  const fraudPercentiles = useMemo(() => {
    if (fraudScores.length < 8) return null; // fallback for small sample sizes
    const sorted = [...fraudScores].sort((a,b)=>a-b);
    const pct = (p: number) => {
      if (sorted.length === 0) return undefined;
      const idx = (sorted.length - 1) * p;
      const lo = Math.floor(idx); const hi = Math.ceil(idx);
      if (lo === hi) return sorted[lo];
      const w = idx - lo; return sorted[lo] * (1 - w) + sorted[hi] * w;
    };
    return {
      p60: pct(0.60) ?? 0,
      p90: pct(0.90) ?? 0,
    };
  }, [fraudScores]);

  const fraudToneInfo = useMemo(() => {
    const fs = selected?.fraud_score;
    if (fs == null || isNaN(fs)) return { tone: 'neutral' as const, subtitle: undefined };
    if (fraudPercentiles) {
      // Percentile driven tiers
      if (fs >= fraudPercentiles.p90) return { tone: 'high' as const, subtitle: 'High Risk (top 10%)' };
      if (fs >= fraudPercentiles.p60) return { tone: 'medium' as const, subtitle: 'Elevated (top 40%)' };
      return { tone: 'low' as const, subtitle: 'Lower Risk' };
    }
    // Fallback static thresholds when not enough data
    if (fs >= 75) return { tone: 'high' as const, subtitle: 'High Risk' };
    if (fs >= 40) return { tone: 'medium' as const, subtitle: 'Elevated' };
    return { tone: 'low' as const, subtitle: 'Low Risk' };
  }, [selected?.fraud_score, fraudPercentiles]);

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
                icon={<MaterialIcon name={ICON_KEYS.SCORE} variant="rounded" aria-hidden />}
                value={selected?.fraud_score != null ? String(selected.fraud_score) : '—'}
                tone={fraudToneInfo.tone as MetricTone}
                subtitle={fraudToneInfo.subtitle}
              />
              {/* Prior Disputes */}
              <CaseMetricCard
                label="Prior Disputes"
                icon={<MaterialIcon name={ICON_KEYS.DISPUTE} variant="rounded" aria-hidden />}
                value={selected?.prior_disputes != null ? String(selected?.prior_disputes) : '—'}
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
                icon={<MaterialIcon name={ICON_KEYS.PRODUCT} variant="rounded" aria-hidden />}
                value={selected?.product || '—'}
                subtitle={selected?.channel ? `Channel: ${selected.channel}` : undefined}
              />
              {/* Dollar Amount */}
              <CaseMetricCard
                label="Amount (USD)"
                icon={<MaterialIcon name={ICON_KEYS.AMOUNT} variant="rounded" aria-hidden />}
                value={selected?.amount_usd != null ? selected.amount_usd.toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 2 }) : '—'}
                subtitle={selected?.txn_country ? selected.txn_country : undefined}
                tone={selected?.amount_usd != null ? (selected.amount_usd >= 10000 ? 'high' : selected.amount_usd >= 2500 ? 'medium' : 'low') : 'neutral'}
              />
            </div>

            {/* Chat Window (wrapper removed) */}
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
              onBack={() => router.push('/dashboard')}
              onReady={() => {
                try {
                  const alertParam = searchParams.get('alert');
                  const taskKey = 'summarize';
                  const currentAlert = alertParam || (selected?.alert_id || selected?.case_id || '');
                  if (!currentAlert) return;
                  const sessionKey = `copilot.autoRun:${currentAlert}:${taskKey}`;
                  const already = typeof window !== 'undefined' && sessionStorage.getItem(sessionKey);
                  if (!already) {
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
  icon: React.ReactNode; // allow emoji strings or JSX icons
  subtitle?: string;
  tone?: MetricTone;
  title?: string;
}) {
  // Styled similar to QuickActions icons: gradient + ring + foreground color per tone
  const toneMeta: Record<MetricTone, { gradient: string; fg: string; ring: string }> = {
    high: {
      gradient: 'from-rose-500/25 via-red-500/15 to-amber-500/25 dark:from-rose-400/25 dark:via-red-400/15 dark:to-amber-400/20',
      fg: 'text-rose-600 dark:text-rose-300',
      ring: 'ring-rose-500/40',
    },
    medium: {
      gradient: 'from-amber-500/25 via-orange-500/15 to-yellow-500/25 dark:from-amber-400/25 dark:via-orange-400/15 dark:to-yellow-400/20',
      fg: 'text-amber-600 dark:text-amber-300',
      ring: 'ring-amber-500/40',
    },
    low: {
      gradient: 'from-emerald-500/25 via-teal-500/15 to-lime-500/25 dark:from-emerald-400/25 dark:via-teal-400/15 dark:to-lime-400/20',
      fg: 'text-emerald-600 dark:text-emerald-300',
      ring: 'ring-emerald-500/40',
    },
    neutral: {
      gradient: 'from-blue-500/25 via-indigo-500/15 to-slate-500/20 dark:from-blue-400/25 dark:via-indigo-400/15 dark:to-slate-400/20',
      fg: 'text-blue-600 dark:text-blue-300',
      ring: 'ring-blue-500/40',
    },
  };
  // Dynamic font scaling thresholds by character length
  const len = value ? value.length : 0;
  let sizeClass = 'text-lg';
  if (len > 28) sizeClass = 'text-xs';
  else if (len > 22) sizeClass = 'text-sm';
  else if (len > 16) sizeClass = 'text-base';
  // Keep single line but shrink; if still overflows, allow fade with truncate
  return (
    <div
      className="p-4 rounded-2xl bg-white shadow-sm flex items-center gap-4 dark:bg-gray-800/80 group relative overflow-hidden"
      title={title || value}
    >
      {/* subtle radial highlight on hover similar to QuickActions */}
      <span className="pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300 bg-[radial-gradient(circle_at_30%_20%,rgba(255,255,255,0.6),transparent_60%)]" />
      {(() => {
        const meta = toneMeta[tone];
        return (
          <IconBadge gradient={meta.gradient} ring={meta.ring} fg={meta.fg}>
            <span className="select-none leading-none text-2xl">{icon}</span>
          </IconBadge>
        );
      })()}
      <div className="min-w-0 flex-1">
        <div className="text-[11px] uppercase tracking-wide text-gray-500 dark:text-gray-400">{label}</div>
        <div className={`font-semibold leading-snug ${sizeClass} truncate`}>{value}</div>
        {subtitle && <div className="text-[11px] mt-0.5 text-gray-500 dark:text-gray-400 truncate">{subtitle}</div>}
      </div>
      {/* subtle outline on hover */}
      <span className="pointer-events-none absolute inset-0 rounded-2xl ring-0 group-hover:ring-1 ring-blue-500/15 transition-all duration-300" />
    </div>
  );
}
