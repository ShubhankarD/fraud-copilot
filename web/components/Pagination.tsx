// /components/Pagination.tsx
"use client";
import React from "react";
import MaterialIcon, { ICON_KEYS } from "@/components/MaterialIcon";

export function Pagination({
  page,
  setPage,
  totalPages,
}: {
  page: number;
  setPage: (p: number) => void;
  totalPages: number;
}) {
  return (
    <div className="flex items-center gap-2">
      <button
        onClick={() => setPage(Math.max(1, page - 1))}
        disabled={page === 1}
        aria-label="Previous page"
        className="p-2 rounded-md border bg-white dark:bg-gray-800 disabled:opacity-50"
      >
        <MaterialIcon name={ICON_KEYS.CHEVRON_LEFT} aria-hidden />
      </button>
      <nav aria-label="Pagination" className="flex items-center gap-1">
        {Array.from({ length: totalPages }).map((_, i) => {
          const p = i + 1,
            active = p === page;
          return (
            <button
              key={p}
              onClick={() => setPage(p)}
              aria-current={active ? "page" : undefined}
              className={`px-3 py-1 rounded-md text-sm border focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${active ? "bg-[#09214f] text-white" : "bg-white dark:bg-gray-800"}`}
            >
              {p}
            </button>
          );
        })}
      </nav>
      <button
        onClick={() => setPage(Math.min(totalPages, page + 1))}
        disabled={page === totalPages}
        aria-label="Next page"
        className="p-2 rounded-md border bg-white dark:bg-gray-800 disabled:opacity-50"
      >
        <MaterialIcon name={ICON_KEYS.CHEVRON_RIGHT} aria-hidden />
      </button>
    </div>
  );
}
