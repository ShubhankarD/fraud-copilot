// /lib/cases.ts
export type CaseType = {
  alert_id: string;
  priority?: string;
  severity?: string;
  status?: string;
  assigned_at?: string;
  assigned_to?: number;
  sla_due?: string;
  sla_target_hours?: number;
  customer_name?: string;
  merchant?: string;
};

// status normalization used by filters & display across pages
export type CanonicalStatus = "open" | "pending_review" | "closed" | "unknown";

export const normalizeStatus = (s?: string): CanonicalStatus => {
  const raw = (s || "").toLowerCase().trim();
  if (!raw) return "open";
  if (
    raw.includes("closed") ||
    raw.includes("resolved") ||
    raw.includes("complete")
  )
    return "closed";
  if (
    raw.includes("pending") ||
    raw.includes("review") ||
    raw.includes("in_review") ||
    raw.includes("under review") ||
    raw.includes("under_review")
  )
    return "pending_review";
  if (raw.includes("open") || raw.includes("new") || raw.includes("active"))
    return "open";
  return "unknown";
};

export type StatusFilter = "all" | "open" | "pending_review" | "closed";
export const normalizeFilter = (v?: string | null): StatusFilter => {
  const raw = (v || "").toLowerCase().trim();
  if (!raw || raw === "all") return "all";
  if (
    raw.includes("closed") ||
    raw.includes("resolved") ||
    raw.includes("complete")
  )
    return "closed";
  if (
    raw.includes("pending") ||
    raw.includes("review") ||
    raw.includes("in_review") ||
    raw.includes("under review") ||
    raw.includes("under_review")
  )
    return "pending_review";
  if (raw.includes("open") || raw.includes("new") || raw.includes("active"))
    return "open";
  return "all";
};

export const toProperCase = (s?: string) =>
  (s || "")
    .replace(/[_-]+/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
