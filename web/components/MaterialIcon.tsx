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
  size?: number | string;
  className?: string;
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
  // Allow logical keys (preferred) or raw Material names (fallback)
  name: IconKey | string;
  variant?: "outlined" | "rounded";
  size?: number | string; // px or CSS size string
  className?: string;
};

export default function MaterialIcon(props: MaterialIconProps) {
  const cfg = useIconConfig();
  const {
    name: rawName,
    variant: propVariant,
    size: propSize,
    className: propClassName = "",
    ...rest
  } = props;

  let variant: "outlined" | "rounded" = (propVariant ?? cfg.variant ?? "outlined");
  if (variant !== "outlined" && variant !== "rounded") variant = "outlined"; // safety clamp
  const size = typeof propSize !== "undefined" ? propSize : (cfg.size ?? 20);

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
  const style: React.CSSProperties = useMemo(
    () => ({
      fontSize: typeof size === "number" ? `${size}px` : (size as string),
      lineHeight: 1,
    }),
    [size]
  );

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
      style={style}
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
