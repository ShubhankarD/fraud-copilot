'use client';
import React from 'react';
export default function TypingDots() {
  return (
    <div className="flex gap-1 items-center pl-2">
      <span className="sr-only">Typing…</span>
      <div className="h-2 w-2 rounded-full bg-gray-400 animate-bounce [animation-delay:-0.3s]" />
      <div className="h-2 w-2 rounded-full bg-gray-400 animate-bounce [animation-delay:-0.15s]" />
      <div className="h-2 w-2 rounded-full bg-gray-400 animate-bounce" />
    </div>
  );
}
