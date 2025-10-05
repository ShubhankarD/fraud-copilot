// /components/AlertsFilters.tsx
"use client";
import React from "react";
import PrioritySelect from "@/components/PrioritySelect";
import StatusSelect from "@/components/StatusSelect";
import type { StatusFilter } from "@/lib/cases";

export function AlertsFilters({
  priority,
  status,
  onPriority,
  onStatus,
}: {
  priority: "all" | "low" | "medium" | "high";
  status: StatusFilter;
  onPriority: (v: "all" | "low" | "medium" | "high") => void;
  onStatus: (v: StatusFilter) => void;
}) {
  return (
    <div
      data-section="filters"
      className="flex flex-col sm:flex-row items-start sm:items-center gap-3 mb-8"
    >
      <div className="flex items-center gap-2 w-full sm:w-auto">
        <PrioritySelect value={priority} onChange={onPriority} />
        <StatusSelect value={status} onChange={onStatus} />
      </div>
    </div>
  );
}
