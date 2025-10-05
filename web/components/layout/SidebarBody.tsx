import React from "react";

type SidebarBodyProps = {
  main: React.ReactNode; // centered main column (KPIs, filters, table, footer)
  sidebar?: React.ReactNode; // AI Insights, Notifications
  gapClassName?: string; // override spacing between columns/stack (default uses token)
  mainWidthClassName?: string; // override main column width
  sidebarWidthClassName?: string; // override sidebar width
};

/**
 * Two-column body that centers the main column and places sidebar to its right on md+.
 * Stacks vertically on small screens.
 * Uses Tailwind tokens: gap-section-gap for uniform spacing.
 */
export default function SidebarBody({
  main,
  sidebar,
  gapClassName = "gap-section-gap",
  mainWidthClassName = "w-full md:max-w-[740px] min-w-0",
  sidebarWidthClassName = "w-full md:w-[360px] md:shrink-0",
}: SidebarBodyProps) {
  return (
    <div
      className={`flex flex-col md:flex-row md:justify-center md:items-start ${gapClassName}`}
    >
      {/* Centered main column */}
      <section className={mainWidthClassName}>{main}</section>

      {/* Sidebar to the RIGHT of the centered main column on md+; stacks below on mobile */}
      {sidebar ? (
        <aside className={sidebarWidthClassName}>{sidebar}</aside>
      ) : null}
    </div>
  );
}
