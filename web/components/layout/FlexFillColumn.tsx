"use client";
import React from 'react';

type Gap = 'sm' | 'md' | 'lg';

/**
 * A column that fills vertical space, applies min-h-0 to allow inner scroll areas,
 * and uses standardized gap tokens.
 */
export const FlexFillColumn: React.FC<React.PropsWithChildren<{ gap?: Gap; className?: string }>> = ({
  children,
  gap = 'md',
  className = '',
}) => {
  const gapClass =
    gap === 'sm'
      ? 'gap-section-gap-sm'
      : gap === 'lg'
        ? 'gap-section-gap-lg'
        : 'gap-section-gap';
  return (
    <div className={`flex flex-col flex-1 min-h-0 ${gapClass} ${className}`}>
      {children}
    </div>
  );
};

export default FlexFillColumn;