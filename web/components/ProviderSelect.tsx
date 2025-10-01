'use client';
import React from 'react';
import { Provider } from '../lib/types';

const DEFAULT_MODEL: Record<Provider, string> = {
  heuristic: '',
  ollama: 'llama3:8b',
  openai: 'gpt-4o-mini',
};

export default function ProviderSelect({
  provider, setProvider, model, setModel, streaming, setStreaming
}: {
  provider: Provider; setProvider: (p: Provider) => void;
  model: string; setModel: (m: string) => void;
  streaming: boolean; setStreaming: (v: boolean) => void;
}) {
  const handleProviderChange = (p: Provider) => {
    setProvider(p);
    // Whenever provider changes, update model to that provider’s sensible default
    setModel(DEFAULT_MODEL[p]);
    // Optional: turn off streaming if heuristic is chosen (your ChatWindow also guards this)
    if (p === 'heuristic' && streaming) setStreaming(false);
  };

  const disabledModel = provider === 'heuristic';

  return (
    <div className="space-y-2">
      <label className="block control-label">Provider</label>
      <select
        className="w-full border rounded px-2 py-1 text-sm font-medium tracking-tight"
        value={provider}
        onChange={e => handleProviderChange(e.target.value as Provider)}
      >
        <option value="heuristic">Heuristic (no LLM)</option>
        <option value="ollama">Local (Ollama)</option>
        <option value="openai">OpenAI (ChatGPT)</option>
      </select>

      <label className="block text-xs font-semibold mt-2">Model</label>
      <label className="block control-label mt-2">Model</label>
      <input
        className="w-full border rounded px-2 py-1 text-sm font-medium tracking-tight"
        placeholder={provider === 'openai' ? 'gpt-4o-mini' : provider === 'ollama' ? 'llama3:8b' : '—'}
        value={model}
        onChange={e => setModel(e.target.value)}
        disabled={disabledModel}
      />

      <div className="flex items-center gap-2 mt-2">
        <input
          id="streaming"
          type="checkbox"
          className="accent-blue-600"
          checked={streaming}
          onChange={e => setStreaming(e.target.checked)}
          disabled={provider==='heuristic'}
        />
        <label htmlFor="streaming" className="control-label">Streaming</label>
      </div>
    </div>
  );
}
