import React, { useContext, useMemo } from "react";

// ===== Single source of truth: the default alias → material name map =====
export const DEFAULT_ICON_NAME_MAP = {
  // sorting / chevrons
  sort_asc: "arrow_upward",
  sort_desc: "arrow_downward",
  chevron_up: "chevron_up",
  chevron_down: "chevron_down",
  chevron_left: "chevron_left",
  chevron_right: "chevron_right",
  // common actions
  open: "open_in_new",
  external: "open_in_new",
  // KPI / illustrative
  fire: "whatshot",
  pending_actions: "pending_actions",
  hourglass: "hourglass_empty",
  check: "check_circle",
  warning: "warning",
  assignment: "assignment",
  score: "star_half",
  dispute: "gavel",
  product: "account_balance",
  amount: "money_range",
  next_best_action: "stars_2",
  summarize: "summarize",
  explain_score: "feature_search",
  draft_sar: "edit_note",
} as const;

// Keys derived from the map (no drift)
export type IconKey = keyof typeof DEFAULT_ICON_NAME_MAP;

// Enum-like uppercase helper (e.g., ICON_KEYS.SORT_ASC)
export const ICON_KEYS: Record<Uppercase<IconKey>, IconKey> = Object.keys(
  DEFAULT_ICON_NAME_MAP
).reduce(
  (acc, k) => {
    const key = k as IconKey;
    acc[k.toUpperCase() as Uppercase<IconKey>] = key;
    return acc;
  },
  {} as Record<Uppercase<IconKey>, IconKey>
);

// Optional: list of keys (useful for dropdowns/autocomplete)
export const ICON_KEY_LIST = Object.keys(DEFAULT_ICON_NAME_MAP) as IconKey[];

// ===== Context & config typing =====
export type IconNameMap = Partial<Record<IconKey, string>>;

export type IconConfig = {
  variant?: "outlined" | "rounded"; // limited to two variants
  className?: string; // baseline class(es) applied to every icon (e.g., sizing utilities)
  nameMap?: IconNameMap; // only known keys are overridable
};

const IconConfigContext = React.createContext<IconConfig | undefined>(
  undefined
);

export function IconProvider({
  value,
  children,
}: {
  value: IconConfig;
  children: React.ReactNode;
}) {
  return (
    <IconConfigContext.Provider value={value}>
      {children}
    </IconConfigContext.Provider>
  );
}

export function useIconConfig(): IconConfig {
  const ctx = useContext(IconConfigContext);
  return ctx ?? {};
}

// ===== Component =====
type MaterialIconProps = React.HTMLAttributes<HTMLSpanElement> & {
  name: IconKey | string;           // logical key or raw ligature
  variant?: "outlined" | "rounded"; // which Google font family variant
  className?: string;               // utility classes (color/size) now preferred over inline style
};

export default function MaterialIcon(props: MaterialIconProps) {
  const cfg = useIconConfig();
  const { name: rawName, variant: propVariant, className: propClassName = "", ...rest } = props;

  let variant: "outlined" | "rounded" = (propVariant ?? cfg.variant ?? "outlined");
  if (variant !== "outlined" && variant !== "rounded") variant = "outlined"; // safety clamp
  // Size is no longer handled inline; caller supplies text-size classes if needed.

  // separate ARIA from other props
  const restAny = rest as any;
  const {
    "aria-hidden": ariaHiddenProp,
    "aria-label": ariaLabelProp,
    "aria-labelledby": ariaLabelledByProp,
    role: roleProp,
    ...restProps
  } = restAny || {};

  const mergedClassName = useMemo(
    () => [cfg.className, propClassName].filter(Boolean).join(" "),
    [cfg.className, propClassName]
  );

  // Resolve logical key → material symbol; fallback to raw name if not a known key
  const key = rawName as IconKey;
  const resolvedName = (
    cfg.nameMap?.[key] ??
    DEFAULT_ICON_NAME_MAP[key] ??
    rawName
  ).toString();

  // Use Google-provided variant class names (material-symbols-outlined, -rounded, -sharp, -filled, -two-tone)
  const variantClass = `material-symbols-${variant}`;
  // No inline style; rely on CSS classes (e.g., text-base, text-lg). Keep line-height normalization via class if desired.
  const style: React.CSSProperties | undefined = undefined;

  const hasExplicitAriaHidden = typeof ariaHiddenProp !== "undefined";
  const hasAriaLabel =
    typeof ariaLabelProp === "string" && ariaLabelProp.trim() !== "";
  const hasAriaLabelledBy =
    typeof ariaLabelledByProp === "string" && ariaLabelledByProp.trim() !== "";
  const hasRoleImg = roleProp === "img";
  const finalAriaHidden = hasExplicitAriaHidden
    ? ariaHiddenProp
    : !(hasAriaLabel || hasAriaLabelledBy || hasRoleImg);

  return (
    <span
      className={`${variantClass} ${mergedClassName}`}
      aria-hidden={finalAriaHidden}
      {...(roleProp ? { role: roleProp } : {})}
      {...(hasAriaLabel ? { "aria-label": ariaLabelProp } : {})}
      {...(hasAriaLabelledBy ? { "aria-labelledby": ariaLabelledByProp } : {})}
      {...restProps}
    >
      {resolvedName}
    </span>
  );
}
