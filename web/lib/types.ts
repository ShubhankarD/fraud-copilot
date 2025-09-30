export type Provider = 'heuristic' | 'openai' | 'ollama';
export type Task = 'summarize' | 'next_best_action' | 'explain_score' | 'draft_sar' | 'compliance_checklist';
export interface CaseRow {
  // New primary identifier for alerts. Keep case_id for backwards compatibility.
  alert_id?: string;
  case_id?: string;
  txn_id: string;
  timestamp: string;
  product: 'Card' | 'ACH' | 'Zelle' | 'Wire' | 'ATM';
  channel: 'Web' | 'Mobile' | 'Branch';
  amount_usd: number;
  txn_country: string;
  merchant: string;
  fraud_score: number;
  reason_code: string;
  rule_hit: string;
  customer_segment: 'Mass Affluent' | 'Retail' | 'Private Banking';
  tenure_days: number;
  prior_disputes: number;
  linked_case: string | null;
  sla_target_hours: 24 | 48 | 72;
  // Optional priority field (new). Use strings for flexibility; common values: 'low'|'medium'|'high'
  priority?: string;
}

// Alias for the new domain term. Keep CaseRow for backward compatibility.
export type AlertRow = CaseRow;

export interface Message {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  provider?: Provider;
  meta?: Record<string, any>;
}

export interface StatusMeta {
  mode: 'Heuristic' | 'Ollama' | 'OpenAI';
  model?: string;
  streaming: boolean;
  connected?: boolean;
  host?: string;
  thinking?: boolean;
  latencyMs?: number;
}
