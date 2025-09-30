'use client';
import React from 'react';
import TypingDots from './TypingDots';
import clsx from 'clsx';

export default function StatusPill({
  label,
  streaming,
  thinking,
  latencyMs,
}: {
  label: string;
  streaming: boolean;
  thinking?: boolean;
  latencyMs?: number;
}) {
  return (
    <div
      className={clsx(
        'inline-flex items-center gap-3 rounded-full px-3 py-1.5 border shadow-sm',
        // Light mode
        'bg-white/90 text-gray-700 border-gray-200 backdrop-blur-sm',
        // Dark mode
        'dark:bg-gray-800/80 dark:text-gray-100 dark:border-gray-700 dark:backdrop-blur-sm'
      )}
    >
      {/* Main label */}
      <span className="text-sm font-medium">
        {thinking ? 'Thinking…' : label}
      </span>

      {/* Streaming indicator */}
      <span
        className={clsx(
          'flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium border',
          streaming
            ? 'border-green-500 text-green-700 bg-green-50 dark:text-green-300 dark:bg-green-900/30 dark:border-green-600'
            : 'border-gray-300 text-gray-600 bg-gray-50 dark:text-gray-300 dark:bg-gray-700 dark:border-gray-600'
        )}
      >
        <span
          className={clsx(
            'h-2 w-2 rounded-full',
            streaming ? 'bg-green-500' : 'bg-gray-400 dark:bg-gray-500'
          )}
        />
        {streaming ? 'Live' : 'Idle'}
      </span>

      {/* Thinking animation */}
      {thinking && <TypingDots />}

      {/* Latency */}
      {typeof latencyMs === 'number' && (
        <span className="text-xs text-gray-400 dark:text-gray-300">{latencyMs} ms</span>
      )}
    </div>
  );
}
