// /components/layout/SidebarLayout.tsx
import React from "react";

export default function SidebarLayout({
  header,
  main,
  sidebar,
  backgroundVariant = "blue-split",
}: {
  header?: React.ReactNode;
  main: React.ReactNode;
  sidebar?: React.ReactNode;
  backgroundVariant?: "blue-split" | "plain";
}) {
  return (
    <div className={backgroundVariant === "blue-split" ? "" : ""}>
      {header}
      <main className="p-10 mt-6 sm:mt-8 md:mt-12">
        <div className="max-w-7xl mx-auto">
          {/* Stack on mobile; 2+1 grid with sidebar on the RIGHT for md+ */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-start">
            <section className="md:col-span-2">{main}</section>
            {sidebar ? (
              <aside className="md:col-span-1">{sidebar}</aside>
            ) : null}
          </div>
        </div>
      </main>
    </div>
  );
}
