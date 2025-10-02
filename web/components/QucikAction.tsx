'use client';
import React from 'react';
import { Task } from '../lib/types';
import { taskLabel } from '../lib/tasks';

type Props = { onRun: (task: Task) => void };

/** Exactly 4 items for a strict 2×2 grid */
const ACTIONS: Task[] = [
  'next_best_action',
  'summarize',
  'explain_score',
  'draft_sar',
];

/** Simple inline icons (no extra deps) */
const Icon = {
  nba: () => (
    <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden>
      <circle cx="12" cy="12" r="8.25" strokeWidth="1.5" />
      <path strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" d="m14.5 9.5-2.2 5.2L7.5 14.5l5.2-2.2 1.8-2.8Z"/>
    </svg>
  ),
  summarize: () => (
    <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden>
      <rect x="4" y="3.5" width="16" height="17" rx="2" strokeWidth="1.5" />
      <path strokeWidth="1.5" d="M7 7h7m-7 4h10m-7 4h7" />
    </svg>
  ),
  explain: () => (
    <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden>
      <circle cx="10.5" cy="10.5" r="5.5" strokeWidth="1.5" />
      <path strokeWidth="1.5" strokeLinecap="round" d="M15 15l4 4" />
      <path strokeWidth="1.5" strokeLinecap="round" d="M10.5 8.2c.9 0 1.6.6 1.6 1.4 0 1.1-1.6 1.2-1.6 2.4m0 2h.01" />
    </svg>
  ),
  sar: () => (
    <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden>
      <path strokeWidth="1.5" d="M14 3.5H7a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9.5L14 3.5Z" />
      <path strokeWidth="1.5" d="M14 3.5V9.5h6" />
      <path strokeWidth="1.5" strokeLinecap="round" d="M9.5 16.5l2.2-.5 4.3-4.3a1 1 0 0 0-1.4-1.4l-4.3 4.3-.8 1.9Z" />
    </svg>
  ),
};

export default function QuickActions({ onRun }: Props) {
  return (
    <div className="grid grid-cols-2 gap-3">
      {ACTIONS.map((task) => {
        const label = taskLabel(task);
        const Ico =
          task === 'next_best_action' ? Icon.nba :
          task === 'summarize'        ? Icon.summarize :
          task === 'explain_score'    ? Icon.explain :
          Icon.sar;

      return (
        <button
          key={task}
          onClick={() => onRun(task)}
          className="
            w-full h-24
            flex flex-col items-start justify-center gap-2
            rounded-lg border shadow-sm px-3
            text-sm font-medium text-gray-700 bg-white
            hover:bg-blue-50 hover:border-blue-400 hover:text-blue-700
            dark:bg-gray-800 dark:text-gray-200 dark:border-gray-700
            dark:hover:bg-gray-700 dark:hover:text-blue-300
            transition-all duration-200 ease-out
            hover:shadow-lg hover:-translate-y-1 active:scale-[0.96] active:shadow-sm
            focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500
            will-change-transform
          "
        >
          <Ico />
          <span className="text-left leading-tight">{label}</span>
        </button>
      );})}
    </div>
  );
}
