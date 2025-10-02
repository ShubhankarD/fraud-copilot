"use client";
import React, { useEffect, useRef, useState } from "react";

type Priority = "all" | "low" | "medium" | "high";

interface Props {
  value: Priority;
  onChange: (v: Priority) => void;
  className?: string;
}

const OPTIONS: { value: Priority; label: string }[] = [
  { value: "all", label: "All priorities" },
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
];

export default function PrioritySelect({ value, onChange, className = "" }: Props) {
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState<number>(() => OPTIONS.findIndex((o) => o.value === value));
  const containerRef = useRef<HTMLDivElement | null>(null);
  const listRef = useRef<HTMLUListElement | null>(null);
  const itemsRef = useRef<Array<HTMLLIElement | null>>([]);

  useEffect(() => {
    setHighlight(OPTIONS.findIndex((o) => o.value === value));
  }, [value]);

  // close on outside click
  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (!containerRef.current) return;
      if (!containerRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  useEffect(() => {
    if (open) {
      // ensure highlighted item is visible
      const el = itemsRef.current[highlight];
      if (el && listRef.current) {
        const rect = el.getBoundingClientRect();
        const parentRect = listRef.current.getBoundingClientRect();
        if (rect.top < parentRect.top) el.scrollIntoView({ block: "nearest" });
        if (rect.bottom > parentRect.bottom) el.scrollIntoView({ block: "nearest" });
      }
    }
  }, [open, highlight]);

  const toggle = () => setOpen((s) => !s);

  const onKeyDownButton = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setHighlight((h) => (h < OPTIONS.length - 1 ? Math.max(0, h) : 0));
      // focus will move to list via effect of open
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setOpen(true);
      setHighlight((h) => (h > 0 ? h : OPTIONS.length - 1));
    } else if (e.key === "\"" || e.key === "Enter" || e.key === " ") {
      // space/enter toggles
      e.preventDefault();
      setOpen((s) => !s);
    }
  };

  const onKeyDownList = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlight((h) => Math.min(OPTIONS.length - 1, h + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlight((h) => Math.max(0, h - 1));
    } else if (e.key === "Home") {
      e.preventDefault();
      setHighlight(0);
    } else if (e.key === "End") {
      e.preventDefault();
      setHighlight(OPTIONS.length - 1);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const opt = OPTIONS[highlight];
      if (opt) {
        onChange(opt.value);
        setOpen(false);
      }
    } else if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
    }
  };

  return (
    <div ref={containerRef} className={`relative inline-block ${className}`}>
      {/* Native select fallback (visually hidden) to preserve semantics and non-JS behavior */}
      <select
        aria-hidden={true}
        tabIndex={-1}
        value={value}
        onChange={(e) => onChange(e.target.value as Priority)}
        className="sr-only"
      >
        {OPTIONS.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={toggle}
        onKeyDown={onKeyDownButton}
        className={`w-44 text-sm font-medium control-label text-left rounded-xl px-3 py-2 pr-10 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-100 shadow-sm border border-gray-100/50 dark:border-gray-700 hover:shadow-md hover:border-slate-200 dark:hover:border-gray-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 dark:focus-visible:ring-blue-600 transition tracking-tight`}
      >
        <span className="truncate">{OPTIONS.find((o) => o.value === value)?.label}</span>
        <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-gray-500">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
        </span>
      </button>

      {open && (
        <ul
          ref={listRef}
          role="listbox"
          tabIndex={-1}
          aria-activedescendant={OPTIONS[highlight] ? `priority-opt-${OPTIONS[highlight].value}` : undefined}
          onKeyDown={onKeyDownList}
          className="absolute z-40 mt-2 w-44 max-h-60 overflow-auto rounded-xl bg-white py-1 shadow-lg ring-1 ring-black ring-opacity-5 dark:bg-gray-800 text-sm"
        >
          {OPTIONS.map((o, i) => (
            <li
              key={o.value}
              id={`priority-opt-${o.value}`}
              role="option"
              aria-selected={value === o.value}
              ref={(el) => { void (itemsRef.current[i] = el); }}
              onMouseEnter={() => setHighlight(i)}
              onClick={() => { onChange(o.value); setOpen(false); }}
              className={`cursor-pointer px-3 py-2 text-left text-sm font-medium ${i === highlight ? "bg-gray-100 dark:bg-gray-700" : ""} ${value === o.value ? "font-semibold" : ""} hover:bg-gray-100 dark:hover:bg-gray-700 tracking-tight`}
            >
              {o.label}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
