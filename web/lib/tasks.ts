// lib/tasks.ts
export type Task =
  | 'summarize'
  | 'next_best_action'
  | 'explain_score'
  | 'draft_sar'
  | 'compliance_checklist'
  | 'free_chat'; // ← NEW

export const TASK_LABELS: Record<Task, string> = {
  summarize: 'Summarize Alert',
  next_best_action: 'Next Best Action',
  explain_score: 'Explain Score',
  draft_sar: 'Draft SAR',
  compliance_checklist: 'Compliance Checklist',
  free_chat: 'Chat', // ← NEW
};

export const taskLabel = (t: Task) => TASK_LABELS[t] ?? t.replace(/_/g, ' ');
