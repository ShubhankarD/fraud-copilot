'use client';
import React, { useMemo, useRef, useState, useEffect } from 'react';
import ProviderSelect from './ProviderSelect';
import SectionCard from './SectionCard';
import { CaseRow, AlertRow, Provider, Task } from '../lib/types';

const cx = (...arr: Array<string | false | undefined>) => arr.filter(Boolean).join(' ');

const LABELS: Record<Task, string> = {
  summarize: 'Alert Summary',
  next_best_action: 'Next Action',
  explain_score: 'Explain Score',
  draft_sar: 'Draft SAR',
  compliance_checklist: 'Compliance',
};

function ActionIcon({ task }: { task: Task }) {
  const cls = 'h-6 w-6 shrink-0';
  switch (task) {
    case 'next_best_action':
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden>
          <circle cx="12" cy="12" r="8.25" strokeWidth="1.5" />
          <path strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" d="m14.5 9.5-2.2 5.2L7.5 14.5l5.2-2.2 1.8-2.8Z" />
        </svg>
      );
    case 'summarize':
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden>
          <rect x="4" y="3.5" width="16" height="17" rx="2" strokeWidth="1.5" />
          <path strokeWidth="1.5" d="M7 7h7m-7 4h10m-7 4h7" />
        </svg>
      );
    case 'explain_score':
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden>
          <circle cx="10.5" cy="10.5" r="5.5" strokeWidth="1.5" />
          <path strokeWidth="1.5" strokeLinecap="round" d="M15 15l4 4" />
          <path strokeWidth="1.5" strokeLinecap="round" d="M10.5 8.2c.9 0 1.6.6 1.6 1.4 0 1.1-1.6 1.2-1.6 2.4m0 2h.01" />
        </svg>
      );
    case 'draft_sar':
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden>
          <path strokeWidth="1.5" d="M14 3.5H7a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9.5L14 3.5Z" />
          <path strokeWidth="1.5" d="M14 3.5V9.5h6" />
          <path strokeWidth="1.5" strokeLinecap="round" d="M9.5 16.5l2.2-.5 4.3-4.3a1 1 0 0 0-1.4-1.4l-4.3 4.3-.8 1.9Z" />
        </svg>
      );
    case 'compliance_checklist':
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden>
          <rect x="4" y="3.5" width="16" height="17" rx="2" strokeWidth="1.5" />
          <path strokeWidth="1.5" strokeLinecap="round" d="M8 8.5l1.5 1.5 3-3" />
          <path strokeWidth="1.5" d="M8 13h8M8 16h6" />
        </svg>
      );
    default:
      return null;
  }
}

export default function Sidebar({
  cases,
  selectedCase,
  onSelectCase,
  onUpload,
  provider, setProvider,
  model, setModel,
  streaming, setStreaming,
  onQuickAction,
  currentUser,
  initialFilter,
}: {
  cases: CaseRow[];
  selectedCase?: CaseRow;
  onSelectCase: (c: CaseRow) => void;
  onUpload?: (f: File) => void;
  provider: Provider; setProvider: (p: Provider) => void;
  model: string; setModel: (m: string) => void;
  streaming: boolean; setStreaming: (v: boolean) => void;
  onQuickAction: (t: Task) => void;
  currentUser?: { id: number; email: string; roles?: string[] } | null;
  initialFilter?: string;
}) {
  const [filter, setFilter] = useState(initialFilter || '');
  const [productFilter, setProductFilter] = useState('');
  // Remove activeAction state so buttons do not stay selected

  const fileRef = useRef<HTMLInputElement | null>(null);

  const filtered = cases
    .filter(c =>
      filter
      ? ((c.alert_id || c.case_id || '').includes(filter) ||
        c.merchant.toLowerCase().includes(filter.toLowerCase()))
        : true
    )
    .filter(c => (productFilter ? c.product === productFilter : true));

  const quickActions: Task[] = useMemo(
    () => ['next_best_action', 'summarize', 'explain_score', 'draft_sar', 'compliance_checklist'],
    []
  );

  // Sync filter when cases or initialFilter change (e.g., when navigated from dashboard)
  useEffect(() => {
    setFilter(initialFilter || '');
  }, [cases, initialFilter]);

  // Gradient color classes for each quick action
  const buttonBase = 'w-full flex items-center justify-between gap-2 px-4 py-3 rounded-full font-bold uppercase text-sm transition-colors duration-200 shadow-sm border border-gray-300 dark:border-gray-700 bg-gray-100 dark:bg-gray-900 text-gray-800 dark:text-gray-100';
  const buttonHover = 'hover:bg-blue-600 hover:text-white dark:hover:bg-blue-700';
  const gradients: Record<Task, string> = {
    next_best_action: `${buttonBase} ${buttonHover}`,
    summarize: `${buttonBase} ${buttonHover}`,
    explain_score: `${buttonBase} ${buttonHover}`,
    draft_sar: `${buttonBase} ${buttonHover}`,
    compliance_checklist: `${buttonBase} ${buttonHover}`,
  };

  return (
    // IMPORTANT: do not set overflow here; the <aside> owns scrolling
  <div className="h-full min-h-0 min-w-0 flex flex-col gap-5 p-4 bg-transparent">
  {/* ALERTS */}
  <SectionCard title="Alerts" className="min-w-0">
        <div className="flex flex-col min-h-0">
          <input
            className="w-full border rounded px-2 py-1 text-sm mb-2
                 bg-white text-gray-900 dark:bg-gray-800 dark:text-gray-100 dark:border-gray-700"
            placeholder="Search by alert or merchant"
            value={filter}
            onChange={e => setFilter(e.target.value)}
          />

          <select
            className="w-full border rounded px-2 py-1 text-sm mb-3
                 bg-white text-gray-900 dark:bg-gray-800 dark:text-gray-100 dark:border-gray-700"
            value={productFilter}
            onChange={e => setProductFilter(e.target.value)}
          >
            <option value="">All Products</option>
            <option>Card</option><option>ACH</option><option>Zelle</option>
            <option>Wire</option><option>ATM</option>
          </select>

          {/* Scrollable list */}
          <div
      className="border rounded divide-y border-gray-200 dark:border-gray-700
        min-w-0 overflow-y-auto overscroll-contain max-h-[25vh] scrollbar-thin scrollbar-thumb-gray-400 bg-transparent"
          >
            {filtered.map(c => {
              const id = c.alert_id || c.case_id;
              const isActive = (selectedCase?.alert_id || selectedCase?.case_id) === id;
              return (
                <button
                  key={id}
                  onClick={() => onSelectCase(c)}
                  className={cx(
                    'w-full text-left px-2 py-2 relative flex flex-col text-sm transition-colors overflow-hidden',
                    isActive ? 'bg-blue-50 dark:bg-blue-900/20' : 'hover:bg-blue-50/60 dark:hover:bg-gray-800'
                  )}
                  title={`${id} • $${c.amount_usd.toFixed(2)} • ${c.product} • ${c.merchant} • ${new Date(c.timestamp).toLocaleString()}`}
                >
                  <span
                    className={cx(
                      'absolute left-0 top-0 h-full w-1 rounded-r',
                      isActive ? 'bg-blue-600' : 'bg-transparent'
                    )}
                    aria-hidden="true"
                  />
                  <div className="font-medium truncate">
                    {id} • ${c.amount_usd.toFixed(2)}
                  </div>
                  <div className="text-xs text-gray-600 dark:text-gray-300 truncate">
                    {c.product} • {c.merchant} • {new Date(c.timestamp).toLocaleString()}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </SectionCard>


      {/* Upload moved to Admin page */}

      {/* PROVIDER */}
      <SectionCard title="Provider" className="min-w-0">
        <ProviderSelect
          provider={provider}
          setProvider={setProvider}
          model={model}
          setModel={setModel}
          streaming={streaming}
          setStreaming={setStreaming}
        />
      </SectionCard>

      {/* QUICK ACTIONS */}
      <SectionCard title="Quick Actions" className="min-w-0">
        <div className="flex flex-col gap-3">
          {quickActions.map((t) => {
            return (
              <button
                key={t}
                onClick={() => { onQuickAction(t); }}
                className={cx(
                  'group flex flex-row items-center justify-between gap-1 px-3 py-2 rounded-full text-base font-bold transition-all duration-150',
                  gradients[t],
                  'shadow-lg border-0',
                  'hover:scale-105 active:scale-100',
                )}
                style={{ minHeight: '2rem', minWidth: '7rem', maxWidth: '100%' }}
              >
                <span className="flex-1 text-center leading-tight truncate uppercase text-base text-gray-800 dark:text-gray-100 group-hover:text-white">{LABELS[t]}</span>
                <span className="ml-2 text-gray-800 dark:text-gray-100 group-hover:text-white"><ActionIcon task={t} /></span>
              </button>
            );
          })}
        </div>
      </SectionCard>
    </div>
  );
}
