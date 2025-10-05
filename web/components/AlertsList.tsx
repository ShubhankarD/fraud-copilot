// /components/AlertsList.tsx
"use client";
import React from "react";
import MaterialIcon, { ICON_KEYS } from "@/components/MaterialIcon";
import { CaseType, toProperCase } from "@/lib/cases";
import { PriorityBadge, SLABadge } from "./Badges";

export type SortKey = "id" | "merchant" | "priority" | "status" | "sla";
export function AlertsList({
  cases,
  onOpen,
  onSort,
  activeSort,
  pagedMeta,
}: {
  cases: CaseType[];
  onOpen: (id: string) => void;
  onSort: (k: SortKey) => void;
  activeSort?: { key: SortKey; dir: "asc" | "desc" } | null;
  pagedMeta: { startIndex: number; endIndex: number; total: number };
}) {
  const SortIcon = (k: SortKey) =>
    activeSort?.key === k ? (
      <MaterialIcon
        name={
          activeSort.dir === "asc" ? ICON_KEYS.SORT_ASC : ICON_KEYS.SORT_DESC
        }
        aria-hidden
      />
    ) : null;

  return (
    <div
      data-section="alerts-table"
      className="w-full overflow-hidden rounded-xl"
    >
      {/* desktop */}
      <div className="hidden md:block w-full overflow-x-auto">
        <div role="table" className="w-full">
          <div role="rowgroup" className="sticky top-0 z-10 bg-transparent">
            <div
              role="row"
              className="grid grid-cols-[repeat(5,1fr)_3.5rem] gap-3 items-center px-3 py-1.5 text-sm font-medium"
            >
              {(
                ["id", "merchant", "priority", "status", "sla"] as SortKey[]
              ).map((k) => (
                <div
                  key={k}
                  role="columnheader"
                  tabIndex={0}
                  onClick={() => onSort(k)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onSort(k);
                    }
                  }}
                  aria-sort={
                    activeSort?.key === k
                      ? activeSort.dir === "asc"
                        ? "ascending"
                        : "descending"
                      : "none"
                  }
                  className="cursor-pointer flex items-center justify-between"
                >
                  <span className="capitalize">
                    {k === "id" ? "Alert ID" : k}
                  </span>
                  <div className="ml-2">{SortIcon(k)}</div>
                </div>
              ))}
              <div className="text-center">Copilot</div>
            </div>
          </div>

          <div role="rowgroup" className="mt-4">
            {cases.map((c) => (
              <div role="row" key={c.alert_id} className="mb-4">
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => onOpen(c.alert_id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onOpen(c.alert_id);
                    }
                  }}
                  className="p-3 bg-white dark:bg-gray-900 rounded-xl shadow-sm cursor-pointer transform-gpu transition-transform duration-200 hover:-translate-y-1 hover:shadow-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                >
                  <div className="grid grid-cols-[repeat(5,1fr)_3.5rem] gap-3 items-center">
                    <div className="font-mono text-sm">{c.alert_id}</div>
                    <div className="text-sm font-medium">
                      {toProperCase(c.customer_name || c.merchant) || "—"}
                    </div>
                    <div className="text-sm">
                      <PriorityBadge value={c.priority || c.severity} />
                    </div>
                    <div className="text-sm">
                      {toProperCase(c.status) || "Open"}
                    </div>
                    <div className="text-sm">
                      <SLABadge hours={c.sla_target_hours} />
                    </div>
                    <div className="flex justify-center">
                      <button
                        type="button"
                        aria-label="Open in Copilot"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpen(c.alert_id);
                        }}
                        className="inline-flex items-center justify-center h-9 w-9 rounded-full hover:bg-gray-100 dark:hover:bg-gray-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                      >
                        <MaterialIcon name={ICON_KEYS.OPEN} aria-hidden />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* mobile cards */}
      <div className="md:hidden space-y-2 pb-3">
        {cases.map((c) => (
          <div
            key={`m-${c.alert_id}`}
            tabIndex={0}
            onClick={() => onOpen(c.alert_id)}
            className="p-3 bg-white dark:bg-gray-900 border rounded-full shadow-sm cursor-pointer transform-gpu transition-transform duration-200 hover:-translate-y-1 hover:shadow-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            <div className="flex items-start gap-3">
              <div className="flex-1">
                <div className="text-sm font-semibold">
                  {toProperCase(c.customer_name || c.merchant) || "—"}
                </div>
                <div className="mt-1 text-xs">
                  Alert: <span className="font-mono">{c.alert_id}</span>
                </div>
              </div>
              <button
                className="inline-flex h-9 w-9 items-center justify-center rounded-full hover:bg-gray-100 dark:hover:bg-gray-800"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpen(c.alert_id);
                }}
                aria-label="Open in Copilot"
              >
                <MaterialIcon name={ICON_KEYS.OPEN} aria-hidden />
              </button>
            </div>
            <div className="mt-3 flex items-center gap-4">
              <div className="text-sm">{toProperCase(c.status) || "Open"}</div>
              <SLABadge hours={c.sla_target_hours} />
            </div>
            <div className="mt-2">
              <PriorityBadge value={c.priority || c.severity} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
