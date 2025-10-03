import React from 'react';

type Props = {
  children: React.ReactNode;
  gradient?: string; // classes to append to bg-gradient-to-br
  ring?: string; // ring color classes (e.g., 'ring-blue-200')
  fg?: string; // foreground color classes (e.g., 'text-blue-700')
  size?: string; // width/height classes (e.g., 'h-14 w-14')
  className?: string;
};

export default function IconBadge({ children, gradient = 'from-gray-100 to-gray-50', ring = 'ring-gray-200', fg = 'text-gray-700', size = 'h-14 w-14', className = '' }: Props) {
  return (
    <div
      className={`flex ${size} items-center justify-center rounded-2xl bg-gradient-to-br ${gradient} ring-1 ${ring} ${fg} text-xl font-semibold shadow-sm transition-all duration-300 group-hover:scale-110 group-hover:rotate-[2deg] group-hover:shadow-sm ${className}`}
    >
      {children}
    </div>
  );
}
