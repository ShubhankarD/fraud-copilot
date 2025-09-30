'use client';
import React from 'react';
import { CaseRow } from '../lib/types';
import SectionCard from './SectionCard';

export default function CaseSnapshot({ row }: { row?: CaseRow }) {
  if (!row) {
    return (
      <div className="text-sm text-gray-500 p-4">
  Select an alert to see details.
      </div>
    );
  }

  const fraudScoreColor =
    row.fraud_score > 0.7
      ? 'text-red-600'
      : row.fraud_score > 0.4
      ? 'text-yellow-600'
      : 'text-green-600';

  return (
    <div className="flex flex-col gap-6">
      {/* Fraud Score */}
      <SectionCard title="Fraud Score">
        <p className={`text-2xl font-bold ${fraudScoreColor}`}>
          {row.fraud_score.toFixed(2)}
        </p>
      </SectionCard>

      {/* Quick Stats */}
      <SectionCard title="Stats">
        <div className="grid grid-cols-2 gap-4">
          <Stat label="Disputes" value={row.prior_disputes} />
          <Stat label="Tenure (days)" value={row.tenure_days} />
        </div>
      </SectionCard>

      {/* Customer */}
      <SectionCard title="Customer">
        <div className="flex flex-wrap gap-2">
          <Pill label={row.customer_segment} color="blue" />
          <Pill label={row.product} color="indigo" />
          <Pill label={row.channel} color="purple" />
        </div>
      </SectionCard>

      {/* Reason / Rule */}
      <SectionCard title="Reason">
        <p className="font-medium">{row.reason_code}</p>
        <p className="text-xs text-gray-400 mt-1">Rule: {row.rule_hit}</p>
      </SectionCard>
    </div>
  );
}

/* --- Helpers --- */
function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="bg-gray-50 dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-3 text-center">
      <p className="text-xs text-gray-500 dark:text-gray-400">{label}</p>
      <p className="text-lg font-semibold text-gray-900 dark:text-gray-100">{value}</p>
    </div>
  );
}

function Pill({ label, color }: { label: string; color: string }) {
  const colors: Record<string, string> = {
    blue: 'bg-blue-100 text-blue-800',
    indigo: 'bg-indigo-100 text-indigo-800',
    purple: 'bg-purple-100 text-purple-800',
  };
  return (
    <span
      className={`px-3 py-1 text-xs font-medium rounded-full ${colors[color]}`}
    >
      {label}
    </span>
  );
}
