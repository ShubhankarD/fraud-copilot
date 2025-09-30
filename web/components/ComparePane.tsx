'use client';
import React from 'react';
export default function ComparePane({ left, right }: { left: React.ReactNode; right: React.ReactNode }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <div className="border rounded p-3 bg-white">{left}</div>
      <div className="border rounded p-3 bg-white">{right}</div>
    </div>
  );
}
