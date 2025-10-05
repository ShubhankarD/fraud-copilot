import React from 'react';
import MaterialIcon, { ICON_KEYS } from '@/components/MaterialIcon';
import Pop from '@/components/Pop';
import IconBadge from '@/components/IconBadge';

export type KpiCardKey = 'assigned' | 'high' | 'pending' | 'closed';

export type KpiCardConfig = {
  key: KpiCardKey;
  label: string;
  iconKey: string;
  gradient: string;
  ring: string;
  fg: string;
  usePop?: boolean;
};

export const KPI_CARDS: KpiCardConfig[] = [
  {
    key: 'assigned',
    label: 'Alerts Assigned',
    iconKey: ICON_KEYS.ASSIGNMENT,
    gradient: 'from-blue-100 to-blue-50',
    ring: 'ring-blue-200',
    fg: 'text-blue-700',
    usePop: true,
  },
  {
    key: 'high',
    label: 'High Priority',
    iconKey: ICON_KEYS.FIRE,
    gradient: 'from-rose-100 to-rose-50',
    ring: 'ring-rose-200',
    fg: 'text-rose-700',
  },
  {
    key: 'pending',
    label: 'Pending Actions',
    iconKey: ICON_KEYS.PENDING_ACTIONS,
    gradient: 'from-amber-100 to-amber-50',
    ring: 'ring-amber-200',
    fg: 'text-amber-800',
  },
  {
    key: 'closed',
    label: 'Closed This Week',
    iconKey: ICON_KEYS.CHECK,
    gradient: 'from-emerald-100 to-emerald-50',
    ring: 'ring-emerald-200',
    fg: 'text-emerald-800',
  },
];

type Props = {
  values?: Partial<Record<KpiCardKey, React.ReactNode>>;
  onApplyFilter?: (card: KpiCardKey) => void;
  className?: string;
};

export default function KpiCards({ values = {}, onApplyFilter, className = '' }: Props) {
  return (
    <div data-section="kpi-cards" className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 ${className}`}>
      {KPI_CARDS.map((c) => (
        <button
          key={c.key}
          onClick={() => onApplyFilter?.(c.key)}
          className="p-4 rounded-2xl bg-white shadow-sm hover:shadow-md transform hover:-translate-y-0.5 transition-all flex items-center gap-3 dark:bg-gray-800/80 cursor-pointer border border-transparent hover:border-slate-200 dark:border-gray-700 dark:border-opacity-40 dark:hover:border-gray-600"
        >
          {c.usePop ? (
            <Pop className="inline-block">
              <IconBadge gradient={c.gradient} ring={c.ring} fg={c.fg} size="h-10 w-10">
                <MaterialIcon name={c.iconKey} aria-hidden />
              </IconBadge>
            </Pop>
          ) : (
            <IconBadge gradient={c.gradient} ring={c.ring} fg={c.fg} size="h-10 w-10">
              <MaterialIcon name={c.iconKey} aria-hidden />
            </IconBadge>
          )}

          <div className="flex-1 text-center">
            <div className={`kpi-label ${c.key === 'high' ? 'text-rose-700' : ''}`}>{c.label}</div>
            <div className={`kpi-number mt-1 ${c.key === 'high' ? 'text-rose-700' : c.key === 'pending' ? 'text-amber-800' : c.key === 'closed' ? 'text-emerald-800' : ''}`}>
              {values[c.key] ?? '—'}
            </div>
          </div>
        </button>
      ))}
    </div>
  );
}

// --- Metric-style KPI support (case-specific small cards) ---
export type MetricTone = 'high' | 'medium' | 'low' | 'neutral';
export type MetricConfig = {
  key: string;
  label: string;
  value: string | number | React.ReactNode;
  icon?: React.ReactNode; // prefer MaterialIcon or other JSX
  subtitle?: string;
  tone?: MetricTone;
  title?: string;
};

type MetricsProps = {
  metrics: MetricConfig[];
  className?: string;
};

export function KpiMetrics({ metrics, className = '' }: MetricsProps) {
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

  return (
    <div className={`grid grid-cols-2 sm:grid-cols-4 gap-4 mb-6 flex-shrink-0 ${className}`}>
      {metrics.map((m) => {
        const tone = (m.tone ?? 'neutral') as MetricTone;
        const meta = toneMeta[tone];
        const len = (m.value && m.value.toString) ? m.value.toString().length : 0;
        let sizeClass = 'text-lg';
        if (len > 28) sizeClass = 'text-xs';
        else if (len > 22) sizeClass = 'text-sm';
        else if (len > 16) sizeClass = 'text-base';

        return (
          <div
            key={m.key}
            className="p-4 rounded-2xl bg-white shadow-sm transition-all flex items-center gap-3 dark:bg-gray-800/80 border border-transparent"
            title={m.title || String(m.value)}
          >
            {/* keep subtle radial highlight but no hover transform or pointer cursor */}
            <span className="pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300 bg-[radial-gradient(circle_at_30%_20%,rgba(255,255,255,0.6),transparent_60%)]" />
            <IconBadge gradient={meta.gradient} ring={meta.ring} fg={meta.fg} size="h-10 w-10">
              <span className="select-none leading-none text-2xl">{m.icon ?? <MaterialIcon name={ICON_KEYS.SCORE} variant="rounded" aria-hidden />}</span>
            </IconBadge>

            <div className="flex-1 text-center">
              <div className="text-[11px] uppercase tracking-wide text-gray-500 dark:text-gray-400">{m.label}</div>
              <div className={`font-semibold leading-snug ${sizeClass} truncate`}>{m.value}</div>
              {m.subtitle && <div className="text-[11px] mt-0.5 text-gray-500 dark:text-gray-400 truncate">{m.subtitle}</div>}
            </div>
            <span className="pointer-events-none absolute inset-0 rounded-2xl ring-0 transition-all duration-300" />
          </div>
        );
      })}
    </div>
  );
}
