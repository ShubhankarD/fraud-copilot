'use client';
import React from 'react';
import { Task } from '../lib/types';
import { taskLabel } from '../lib/tasks';
import { FileText, Search, ScrollText, Sparkles } from 'lucide-react';

type Props = { onRun: (task: Task) => void };

/** Exactly 4 items for a strict 2×2 grid */
type QuickActionTask = 'next_best_action' | 'summarize' | 'explain_score' | 'draft_sar';
const ACTIONS: QuickActionTask[] = [
  'next_best_action',
  'summarize',
  'explain_score',
  'draft_sar',
];

/**
 * Icon palette using lucide-react (already in dependencies) for a more modern look.
 * Each task gets a distinct gradient + foreground hue for quick visual parsing.
 */
type ActionIconMeta = { Icon: React.ComponentType<any>; gradient: string; fg: string; ring: string };
// Restrict mapping to tasks we actually render (subset of global Task union)
const iconMeta: Record<QuickActionTask, ActionIconMeta> = {
  next_best_action: {
    Icon: Sparkles, // conveys "insight / recommendation"
    gradient: 'from-violet-500/20 via-fuchsia-500/15 to-amber-400/20 dark:from-violet-400/20 dark:via-fuchsia-400/15 dark:to-amber-300/15',
    fg: 'text-violet-600 dark:text-violet-300',
    ring: 'ring-violet-500/40',
  },
  summarize: {
    Icon: FileText,
    gradient: 'from-blue-500/20 via-cyan-500/15 to-indigo-500/20 dark:from-blue-400/20 dark:via-cyan-400/15 dark:to-indigo-400/15',
    fg: 'text-blue-600 dark:text-blue-300',
    ring: 'ring-blue-500/40',
  },
  explain_score: {
    Icon: Search,
    gradient: 'from-emerald-500/20 via-teal-500/15 to-lime-400/20 dark:from-emerald-400/20 dark:via-teal-400/15 dark:to-lime-300/15',
    fg: 'text-emerald-600 dark:text-emerald-300',
    ring: 'ring-emerald-500/40',
  },
  draft_sar: {
    Icon: ScrollText,
    gradient: 'from-rose-500/20 via-orange-500/15 to-pink-500/20 dark:from-rose-400/20 dark:via-orange-400/15 dark:to-pink-400/15',
    fg: 'text-rose-600 dark:text-rose-300',
    ring: 'ring-rose-500/40',
  },
};

export default function QuickActions({ onRun }: Props) {
  return (
    <div className="grid grid-cols-2 gap-3">
      {ACTIONS.map((task) => {
        const label = taskLabel(task);
        const meta = iconMeta[task];
        const { Icon: Ico, gradient, fg, ring } = meta;
        return (
          <button
            key={task}
            onClick={() => onRun(task)}
            aria-label={label}
            className="group relative w-full h-32 px-4 py-4 flex flex-col items-center justify-center gap-3
              rounded-2xl overflow-hidden text-center
              bg-white/80 dark:bg-gray-800/70 backdrop-blur-sm
              ring-1 ring-gray-200/60 dark:ring-gray-700/60 border border-transparent
              text-slate-700 dark:text-slate-200
              shadow-sm hover:shadow-md hover:-translate-y-1 active:translate-y-0.5 active:shadow-sm
              transition-all duration-300 ease-out will-change-transform
              focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-gray-900
              active:scale-[0.97]
            "
          >
            {/* Glow / radial highlight */}
            <span className="pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300 bg-[radial-gradient(circle_at_30%_20%,rgba(255,255,255,0.6),transparent_60%)]" />
            <div className="flex flex-col items-center justify-center gap-2">
              <div
                className={`flex h-14 w-14 items-center justify-center rounded-2xl
                  bg-gradient-to-br ${gradient}
                  ring-1 ${ring} group-hover:ring-2 group-hover:shadow-sm
                  ${fg}
                  transition-all duration-300 group-hover:scale-110 group-hover:rotate-[2deg]
                `}
              >
                <Ico className="h-8 w-8" strokeWidth={1.75} aria-hidden />
              </div>
              <span className="text-[13px] font-semibold tracking-tight leading-snug bg-clip-text text-transparent bg-gradient-to-r from-slate-700 to-slate-900 dark:from-slate-100 dark:to-slate-300 group-hover:from-blue-700 group-hover:to-indigo-700 dark:group-hover:from-blue-200 dark:group-hover:to-indigo-300">
                {label}
              </span>
            </div>
            {/* Subtle outline on hover */}
            <span className="pointer-events-none absolute inset-0 rounded-2xl ring-0 group-hover:ring-1 ring-blue-500/15 transition-all duration-300" />
          </button>
        );
      })}
    </div>
  );
}
