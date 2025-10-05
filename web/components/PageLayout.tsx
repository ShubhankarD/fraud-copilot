import React from "react";

type PageLayoutProps = {
  header?: React.ReactNode;
  children: React.ReactNode;
  /**
   * "blue-split"     -> 30% blue LEFT / 70% gray RIGHT (vertical split)
   * "blue-split-h"   -> 30% blue TOP  / 70% gray BOTTOM (horizontal split)
   * "plain"          -> solid gray background
   */
  backgroundVariant?: "blue-split" | "blue-split-h" | "plain";
  containerClassName?: string;
  contentClassName?: string;
};

export default function PageLayout({
  header,
  children,
  backgroundVariant = "blue-split-h", // default to horizontal now
  containerClassName = "",
  contentClassName = "",
}: PageLayoutProps) {
  const backgroundClass =
    backgroundVariant === "blue-split-h"
      ? "page-bg--split-h"
      : backgroundVariant === "blue-split"
        ? "page-bg--split"
        : "min-h-screen bg-[#e2e7f5]";

  return (
    <div className={`${backgroundClass} ${containerClassName}`}>
      {/* Full-width header (search lives here) */}
      {header}

      {/* Centered body area below header */}
      <main className={`mt-header-gap px-4 md:px-6 ${contentClassName}`}>
        <div className="mx-auto w-full max-w-[1280px]">{children}</div>
      </main>
    </div>
  );
}
