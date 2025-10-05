// Central non-style UI configuration (behavioral defaults)
export const uiConfig = {
  defaultProvider: 'ollama' as const,
  defaultModels: {
    ollama: 'llama3:8b',
    openai: 'gpt-4o-mini',
  },
  chat: {
    historyWindow: 12,
    autoRunSummarize: true,
  },
  layout: {
    sidebarWidth: 360,
  },
};

export type UIConfig = typeof uiConfig;