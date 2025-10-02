"use client";
import React from 'react';

export interface PageLayoutProps {
  /** Optional header node rendered above scrollable content */
  header?: React.ReactNode;
  /** Main page content */
  children: React.ReactNode;
  /** Additional classes for outer wrapper */
  className?: string;
  /** Choose a background style */
  backgroundVariant?: 'blue-split' | 'none';
  /** If false, disables internal scroll and lets parent control (default true) */
  scrollable?: boolean;
  /** Optional content wrapper class applied to inner scroll area */
  contentClassName?: string;
}

/**
 * PageLayout: reusable shell that encapsulates the shared page background & flex layout.
 * - Handles full-height flex column
 * - Provides optional blue split background (30% brand top / 70% light bottom)
 * - Accepts an arbitrary header and scrollable body content
 */
export default function PageLayout({
  header,
  children,
  className = '',
  backgroundVariant = 'blue-split',
  scrollable = true,
  contentClassName = ''
}: PageLayoutProps) {
  return (
    <div className={`h-screen flex flex-col relative text-gray-900 dark:text-gray-100 ${className}`}>
      {backgroundVariant === 'blue-split' && (
        <div aria-hidden="true" className="absolute inset-0 -z-10">
          <div className="h-[30%] bg-[#09214f] dark:bg-[#09214f]" />
          <div className="h-[70%] bg-[#f6f6f6] dark:bg-gray-900" />
        </div>
      )}
      {header}
      <div className={`flex-1 ${scrollable ? 'overflow-auto' : ''} ${contentClassName}`}>{children}</div>
    </div>
  );
}
