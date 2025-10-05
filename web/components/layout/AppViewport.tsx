"use client";
import React from 'react';

/**
 * Provides a flex column that fills (almost) the viewport accounting for the header gap.
 * Ensures descendants using flex-1/min-h-0 can occupy remaining space.
 */
export const AppViewport: React.FC<React.PropsWithChildren<{ className?: string }>> = ({ children, className = '' }) => {
  return (
    <div
      className={`flex flex-col min-h-[calc(100svh-var(--app-header-gap,48px))] ${className}`}
    >
      {children}
    </div>
  );
};

export default AppViewport;