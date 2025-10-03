import React from 'react';

type MaterialIconProps = React.HTMLAttributes<HTMLSpanElement> & {
  name: string;
  variant?: 'outlined' | 'rounded' | 'sharp' | 'filled' | 'two-tone';
  size?: number | string; // px or CSS size string
  className?: string;
};

export default function MaterialIcon({ name, variant = 'outlined', size = 20, className = '', ...rest }: MaterialIconProps) {
  const variantClass = `material-symbols-${variant}`;
  const style: React.CSSProperties = {
    fontSize: typeof size === 'number' ? `${size}px` : size,
    lineHeight: 1,
  };

  return (
    <span className={`${variantClass} material-symbol ${className}`} style={style} aria-hidden {...rest}>
      {name}
    </span>
  );
}
