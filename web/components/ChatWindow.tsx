// components/ChatWindow.tsx
'use client';

import React, {
  useMemo,
  useState,
  forwardRef,
  useImperativeHandle,
  useRef,
  useEffect,
} from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkBreaks from 'remark-breaks';
import TypingDots from './TypingDots';
import StatusPill from './StatusPill';
import { CaseRow, Message, Provider, Task } from '../lib/types';
import { taskLabel } from '../lib/tasks';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE || 'http://localhost:8001';
const HISTORY_WINDOW = 12; // number of prior turns to send for context

export type ChatWindowHandle = {
  runTask: (task: Task) => void;
  sendMessage: (text: string) => void;
};

type Props = {
  selectedCase?: CaseRow;
  provider: Provider;
  model: string;
  streaming: boolean;

  // Controlled messages for the active case
  messages: Message[];
  onMessagesChange: React.Dispatch<React.SetStateAction<Message[]>>;

  // Optional header title (e.g., "CASE123 • MerchantX")
  title?: string;
};

const ChatWindow = forwardRef<ChatWindowHandle, Props>(function ChatWindow(
  { selectedCase, provider, model, streaming, messages, onMessagesChange, title }: Props,
  ref
) {
  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const [latencyMs, setLatency] = useState<number | undefined>(undefined);
  const [compareMode, setCompareMode] = useState(false);

  // Normalize: never stream for heuristic; default model per provider if blank
  const effectiveStreaming = provider === 'heuristic' ? false : streaming;
  const modelToUse =
    (model || '').trim() ||
    (provider === 'openai'
      ? 'gpt-4o-mini'
      : provider === 'ollama'
        ? 'llama3:8b'
        : 'heuristic');

  const statusLabel = useMemo(() => {
    if (provider === 'heuristic') {
      return `Heuristic mode • streaming ${effectiveStreaming ? 'on' : 'off'}`;
    }
    if (provider === 'ollama') {
      return `Connected: Ollama (${modelToUse}) @ ${process.env.NEXT_PUBLIC_OLLAMA_HOST || 'localhost:11434'}`;
    }
    return `Connected: OpenAI (${modelToUse})`;
  }, [provider, modelToUse, effectiveStreaming]);

  // ---- Streaming helpers ----
  function parsePayload(payload: string): { piece: string; done: boolean } {
    if (payload === '[DONE]') return { piece: '', done: true };
    try {
      const obj = JSON.parse(payload);
      // Surface server-side error tokens
      if (obj && typeof obj.error === 'string') {
        return { piece: `⚠️ ${obj.error}: ${obj.detail || ''}`.trim(), done: false };
      }
      // Surface cache meta if present
      if (obj && obj.cache_hit) {
        return { piece: `[cached response]`, done: false };
      }
      if (typeof obj.token === 'string') return { piece: obj.token, done: false };
      if (obj.done === true) return { piece: '', done: true };
      const piece =
        obj.delta?.content ??
        obj.choices?.[0]?.delta?.content ??
        obj.choices?.[0]?.text ??
        obj.content ??
        '';
      return { piece: piece || '', done: false };
    } catch {
      return { piece: payload, done: false };
    }
  }

  // Make stream helper accept POST (so we can send JSON history)
  async function streamFrom(url: string, init?: RequestInit) {
    const res = await fetch(url, {
      ...init,
      headers: { ...(init?.headers || {}), Accept: 'text/event-stream' },
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`${res.status} ${res.statusText}${text ? ` — ${text}` : ''}`);
    }
    if (!res.body) throw new Error('No response body');

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = '';
    let started = false;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });

      const lines = buf.split(/\r?\n/);
      buf = lines.pop() ?? '';

      for (let line of lines) {
        line = line.trim();
        if (!line || !line.startsWith('data:')) continue;

        const payload = line.replace(/^data:\s*/, '').trim();
        if (!payload) continue;

        const { piece, done: isDone } = parsePayload(payload);

        if (isDone) {
          // close streaming flag
          onMessagesChange((m) => {
            const last = m[m.length - 1];
            if (last?.meta?.streaming) {
              return [...m.slice(0, -1), { ...last, meta: { ...last.meta, streaming: false } }];
            }
            return m;
          });
          continue;
        }

        if (!piece) continue;

        onMessagesChange((m) => {
          const last = m[m.length - 1];
          if (started && last && last.role === 'assistant' && last.meta?.streaming) {
            return [...m.slice(0, -1), { ...last, content: last.content + piece }];
          }
          started = true;
          return [
            ...m,
            {
              id: crypto.randomUUID(),
              role: 'assistant',
              content: piece,
              meta: { streaming: true, provider },
            },
          ];
        });
      }
    }

    // Final close (in case server ended without explicit DONE)
    onMessagesChange((m) => {
      const last = m[m.length - 1];
      if (last?.meta?.streaming) {
        return [...m.slice(0, -1), { ...last, meta: { ...last.meta, streaming: false } }];
      }
      return m;
    });
  }

  // --- Smooth autoscroll (throttled during streaming to avoid strobe) ---
  const listRef = useRef<HTMLDivElement | null>(null);
  const stickToBottomRef = useRef(true);
  const lastScrollAtRef = useRef(0);

  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const onScroll = () => {
      const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
      stickToBottomRef.current = distance <= 80; // near bottom counts as "stuck"
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => el.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    if (!stickToBottomRef.current) return;

    const now = performance.now();
    const isStreaming =
      thinking || (messages.length > 0 && (messages[messages.length - 1] as any)?.meta?.streaming === true);

    const throttleMs = isStreaming ? 120 : 0; // throttle during token stream
    if (now - lastScrollAtRef.current < throttleMs) return;
    lastScrollAtRef.current = now;

    requestAnimationFrame(() => {
      el.scrollTop = el.scrollHeight;
    });
  }, [messages, thinking]);

  const send = async (taskOrText?: Task | string) => {
    try {
      if (!selectedCase) {
        alert('Pick an alert first');
        return;
      }

      // Recognize task keys (so quick actions aren't echoed)
      const TASK_KEYS = [
        'summarize',
        'next_best_action',
        'explain_score',
        'draft_sar',
        'compliance_checklist',
        'free_chat',
      ] as const;
      type TaskKey = typeof TASK_KEYS[number];
      const isTaskKey = (v: unknown): v is TaskKey =>
        typeof v === 'string' && (TASK_KEYS as readonly string[]).includes(v as string);

      let task: Task | undefined;
      let userText = '';

      if (typeof taskOrText === 'string') {
        if (isTaskKey(taskOrText)) {
          task = taskOrText as Task;        // treat as task (no echo)
        } else {
          userText = taskOrText;            // free text
        }
      } else if (taskOrText) {
        task = taskOrText as Task;
      }

      // If typed text (no explicit task), route to free_chat
  const effectiveTask: Task = (task || 'free_chat') as Task;

      const content = userText || (task ? `▶ ${taskLabel(task)}` : input);
      if (!content.trim()) return;

      // Build history INCLUDING the user message we're about to add
      const userMsg: Message = { id: crypto.randomUUID(), role: 'user', content };
      const convo = [...messages, userMsg];
      const historyForApi = convo.slice(-HISTORY_WINDOW).map((m) => ({
        role: m.role,
        content: m.content,
      }));

      // Compute a simple greeted flag: true if any assistant turn in the window
      // contains a greeting like "hi", "hello", "hey", etc.
      const greeted = historyForApi.some((h) =>
        h.role === 'assistant' && /\b(hi|hello|hey|greetings|good\s+(morning|afternoon|evening))\b/i.test(h.content)
      );

      // Push user message to UI
      onMessagesChange((m) => [...m, userMsg]);
      setInput('');

      const start = performance.now();
      setThinking(true);

      if (effectiveStreaming && provider !== 'heuristic') {
        // Stream with POST so we can send JSON history
        await streamFrom(`${API_BASE}/stream`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            provider,
            model: modelToUse,
            task: effectiveTask,
            task_label: taskLabel(effectiveTask),
            alert_id: selectedCase.alert_id || selectedCase.case_id,
            case_id: selectedCase.case_id,
            user_message: content,
            history: historyForApi, // ✅ contextual streaming
            greeted,
          }),
        });
      } else {
        // Non-streaming: also send history
        const res = await fetch(`${API_BASE}/generate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            provider,
            model: modelToUse,
            task: effectiveTask,
            task_label: taskLabel(effectiveTask),
            alert_id: selectedCase.alert_id || selectedCase.case_id,
            case_id: selectedCase.case_id,
            user_message: content,
            history: historyForApi, // ✅ contextual non-streaming
            greeted,
          }),
        });
        if (!res.ok) {
          const text = await res.text().catch(() => '');
          throw new Error(`${res.status} ${res.statusText}${text ? ` — ${text}` : ''}`);
        }
        const data = await res.json().catch(() => ({}));
        onMessagesChange((m) => [
          ...m,
          { id: crypto.randomUUID(), role: 'assistant', content: data?.text ?? JSON.stringify(data) },
        ]);
      }

      setLatency(Math.round(performance.now() - start));
    } catch (e: any) {
      onMessagesChange((m) => [
        ...m,
        { id: crypto.randomUUID(), role: 'assistant', content: `⚠️ ${e?.message || String(e)}` },
      ]);
    } finally {
      setThinking(false);
    }
  };

  useImperativeHandle(ref, () => ({
    runTask: (task: Task) => {
      send(task);
      // Scroll to bottom after quick action
      setTimeout(() => {
        const el = listRef.current;
        if (el) el.scrollTop = el.scrollHeight;
      }, 100);
    },
    sendMessage: (text: string) => send(text),
  }));

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Header */}
      <div className="flex items-center justify-between mb-2">
        <StatusPill
          label={`${title || 'Chat'} • ${statusLabel}`}
          streaming={effectiveStreaming}
          thinking={thinking}
          latencyMs={latencyMs}
        />
        <label className="control-label flex items-center gap-2" htmlFor="compare">
          <input
            id="compare"
            type="checkbox"
            checked={compareMode}
            onChange={(e) => setCompareMode(e.target.checked)}
          />
          Compare mode
        </label>
      </div>

      {/* Messages */}
      <div
        ref={listRef}
        className="flex-1 min-h-0 overflow-auto flex flex-col gap-3 p-3 bg-transparent"
      >
        {messages.map((m) => (
          <div
            key={m.id}
            className={
              m.role === 'user'
                ? 'self-end bg-blue-600 text-white rounded-2xl px-4 py-3 max-w-[85%] shadow whitespace-pre-wrap'
                : 'self-start bg-white text-gray-900 dark:bg-gray-800 dark:text-gray-100 rounded-2xl px-4 py-3 max-w-[85%] shadow border'
            }
          >
            {m.role === 'assistant' ? (
              <div className="prose prose-sm leading-relaxed max-w-none
               prose-headings:mt-3 prose-p:my-2 prose-ul:my-2 prose-ol:my-2 prose-li:my-1
               prose-strong:font-semibold
               prose-pre:whitespace-pre-wrap prose-pre:break-words
               prose-code:px-1 prose-code:py-0.5 prose-code:bg-gray-100 prose-code:rounded ">
                <ReactMarkdown remarkPlugins={[remarkGfm, remarkBreaks]}>
                  {m.content}
                </ReactMarkdown>
              </div>
            ) : (
              <span>{m.content}</span>
            )}
          </div>
        ))}

        {/* Show TypingDots only before streaming starts */}
        {thinking && !(messages.length > 0 && (messages[messages.length - 1] as any)?.meta?.streaming) && (
          <div className="self-start bg-white text-gray-900 rounded-2xl px-4 py-3 max-w-[85%] shadow border">
            <TypingDots />
          </div>
        )}
      </div>

      {/* Composer */}
      <div className="mt-3 flex items-center gap-2 p-2 rounded-xl border border-gray-300 dark:border-gray-700 
                bg-white/80 dark:bg-gray-800/80 shadow-sm">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') send(input); }}
          placeholder={selectedCase ? `Message about ${selectedCase.alert_id || selectedCase.case_id}…` : 'Pick an alert to start…'}
          disabled={!selectedCase}
          className="flex-1 bg-transparent focus:outline-none text-sm font-normal leading-6 px-2 disabled:opacity-60"
        />
        <button
          onClick={() => send(input)}
          disabled={!selectedCase}
          className="rounded-full bg-gradient-to-r from-blue-500 via-purple-500 to-pink-500 
               text-white px-4 py-2 text-sm font-semibold shadow-md
               hover:scale-105 active:scale-95 transform transition disabled:opacity-60"
        >
          Send
        </button>
      </div>

    </div>
  );
});

export default ChatWindow;
