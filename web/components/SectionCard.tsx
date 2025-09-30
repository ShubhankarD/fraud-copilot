'use client';
import React from 'react';
import clsx from 'clsx';

export default function SectionCard({
  title,
  children,
  className,
}: {
  title?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={clsx(
        "rounded-lg border shadow-sm p-4 flex flex-col items-left justify-center",
        "bg-white border-gray-200",
        "dark:bg-gray-800 dark:border-gray-700 dark:shadow-md",
        className
      )}
    >
      {title && (
        <h3 className="text-base font-semibold uppercase tracking-wide mb-3 text-gray-500 dark:text-gray-400">
          {title}
        </h3>
      )}
      <div className="bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 rounded-md">
        {children}
      </div>
    </div>
  );
}
