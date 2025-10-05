// /components/Badges.tsx
import React from "react";

export const PriorityBadge = ({ value }: { value?: string }) => {
  const cls =
    "inline-block rounded-full px-2.5 py-1 text-xs font-medium text-gray-700 dark:text-gray-200";
  return <span className={cls}>{value ? value : "—"}</span>;
};

export const SLABadge = ({ hours }: { hours?: number }) => {
  const base = "inline-block rounded-full px-2 py-0.5 text-xs font-medium";
  const cls =
    hours == null
      ? `${base} bg-gray-100 text-gray-700 dark:bg-gray-800/40`
      : hours <= 24
        ? `${base} bg-rose-100 text-rose-800 dark:bg-rose-900/30`
        : hours <= 48
          ? `${base} bg-amber-100 text-amber-800 dark:bg-amber-900/30`
          : `${base} bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30`;
  return <span className={cls}>{hours ?? "—"}</span>;
};
