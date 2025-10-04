import React from 'react';

type PopProps = {
  children: React.ReactNode;
  active?: boolean; // force the pop state
  className?: string;
  scale?: number; // multiplier, e.g. 1.08
  rotate?: string; // e.g. '2deg'
  strong?: boolean; // use the stronger preset
} & React.HTMLAttributes<HTMLSpanElement>;

export default function Pop({ children, active = false, className = '', scale, rotate, strong = false, ...rest }: PopProps) {
  const styleVars: React.CSSProperties = {
    ...(scale ? { ['--pop-scale' as any]: String(scale) } : {}),
    ...(rotate ? { ['--pop-rotate' as any]: rotate } : {}),
  };

  const classes = [`pop`, strong ? 'pop-strong' : '', active ? 'pop-active' : '', className].filter(Boolean).join(' ');

  return (
    <span className={classes} style={styleVars} {...rest}>
      {children}
    </span>
  );
}
