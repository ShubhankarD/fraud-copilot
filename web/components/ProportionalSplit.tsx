'use client';
import React, { useRef, useState } from 'react';

type Props = {
  left: React.ReactNode;
  center: React.ReactNode;
  right: React.ReactNode;
  sizes?: [number, number, number]; // percentages, sum to 100
  minLeftPct?: number;
  minRightPct?: number;
  minMainPct?: number;
  gutter?: number; // px
};

export default function ProportionalSplit({
  left, center, right,
  sizes = [24, 52, 24],
  minLeftPct = 14,
  minRightPct = 14,
  minMainPct = 36,
  gutter = 6,
}: Props) {
  const [pct, setPct] = useState<[number, number, number]>(sizes);
  const wrapRef = useRef<HTMLDivElement>(null);

  const clamp = (l: number, m: number, r: number) => {
    let L = Math.max(l, minLeftPct);
    let R = Math.max(r, minRightPct);
    let M = Math.max(100 - (L + R), minMainPct);
    const extra = 100 - (L + M + R);
    if (extra) M += extra;
    return [L, M, R] as [number, number, number];
  };

  const startDrag = (side: 'left' | 'right', e: React.MouseEvent) => {
    e.preventDefault();
    const box = wrapRef.current!.getBoundingClientRect();
    const startX = e.clientX;
    const [L0, M0, R0] = pct;

    const onMove = (ev: MouseEvent) => {
      const dxPct = ((ev.clientX - startX) / box.width) * 100;
      if (side === 'left') setPct(clamp(L0 + dxPct, M0 - dxPct, R0));
      else setPct(clamp(L0, M0 + dxPct, R0 - dxPct));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
  };

  return (
    <div
      ref={wrapRef}
      className="h-full w-full grid"
      style={{ gridTemplateColumns: `${pct[0]}% ${gutter}px ${pct[1]}% ${gutter}px ${pct[2]}%` }}
    >
      <aside className="min-w-0 overflow-hidden border-r dark:border-gray-800">{left}</aside>

      <div role="separator" aria-orientation="vertical"
           onMouseDown={(e) => startDrag('left', e)}
           className="cursor-col-resize bg-transparent hover:bg-blue-200/40 dark:hover:bg-blue-900/20" />

      <main className="min-w-0 overflow-auto">{center}</main>

      <div role="separator" aria-orientation="vertical"
           onMouseDown={(e) => startDrag('right', e)}
           className="cursor-col-resize bg-transparent hover:bg-blue-200/40 dark:hover:bg-blue-900/20" />

      <aside className="min-w-0 overflow-hidden border-l dark:border-gray-800">{right}</aside>
    </div>
  );
}
