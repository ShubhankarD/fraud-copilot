// components/ChatWindow.tsx
"use client";

import React, {
  useMemo,
  useState,
  forwardRef,
  useImperativeHandle,
  useRef,
  useEffect,
  useLayoutEffect,
} from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkBreaks from "remark-breaks";
import TypingDots from "./TypingDots";
import { CaseRow, Message, Provider, Task } from "../lib/types";
import { taskLabel } from "../lib/tasks";
import { uiConfig } from "../lib/uiConfig";
import { useElementHeightVar } from "../hooks/useElementHeightVar";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE || "http://localhost:8001";
// Centralized via uiConfig for consistency across chat surfaces
const HISTORY_WINDOW = uiConfig.chat.historyWindow;

export type ChatWindowHandle = {
  runTask: (task: Task) => void;
  sendMessage: (text: string) => void;
  // called by parent when ChatWindow is fully mounted and interactive
  notifyReady?: () => void;
};

type Props = {
  selectedCase?: CaseRow;
  provider: Provider;
  model: string;
  streaming: boolean;
  messages: Message[];
  onMessagesChange: React.Dispatch<React.SetStateAction<Message[]>>;
  title?: string;
  onProviderChange?: (p: Provider) => void;
  onModelChange?: (m: string) => void;
  onReady?: () => void;
  onBack?: () => void; // optional back navigation handler
};

const ChatWindow = forwardRef<ChatWindowHandle, Props>(function ChatWindow(
  {
    selectedCase,
    provider,
    model,
    streaming,
    messages,
    onMessagesChange,
    title,
    onProviderChange,
    onModelChange,
    onReady,
    onBack,
  }: Props,
  ref
) {
  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);
  const [latencyMs, setLatency] = useState<number | undefined>(undefined);
  const [compareMode, setCompareMode] = useState(false);
  const [showModelMenu, setShowModelMenu] = useState(false);
  const [showTopFade, setShowTopFade] = useState(false);
  // Composer height handled via CSS variable --chat-composer-height; we still read a fallback
  // Custom faint scrollbar thumb visibility & position
  const [showThumb, setShowThumb] = useState(false);
  const [thumbTop, setThumbTop] = useState(0);
  const FIXED_THUMB_HEIGHT = 44; // fixed height thumb
  const hideThumbTimerRef = useRef<any>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [fixedHeight, setFixedHeight] = useState<number | null>(null);

  const PROVIDER_MODELS: Record<Provider, string[]> = {
    ollama: ["llama3:8b", "llama3:70b", "mistral:7b"],
    openai: ["gpt-4o-mini", "gpt-4o", "gpt-4.1-mini"],
  };

  const providerLabel: Record<Provider, string> = {
    ollama: "Ollama",
    openai: "OpenAI",
  };

  // Close model menu on outside click
  const menuRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (!menuRef.current) return;
      if (showModelMenu && !menuRef.current.contains(e.target as Node)) {
        setShowModelMenu(false);
      }
    }
    if (showModelMenu) document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [showModelMenu]);

  // Observe composer size and map to CSS variable (--chat-composer-height)
  const composerRef = menuRef; // reuse existing ref
  useElementHeightVar(composerRef as any, "--chat-composer-height", 8);

  // Lock ChatWindow height to available viewport space to prevent vertical growth of the page.
  useLayoutEffect(() => {
    function compute() {
      const el = rootRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const top = rect.top; // distance from viewport top
      const available = window.innerHeight - top - 8; // small bottom gap
      const clamped = Math.max(340, available); // ensure minimum usable height
      setFixedHeight(clamped);
    }
    compute();
    window.addEventListener("resize", compute);
    // Recompute after fonts/layout settle
    const t = setTimeout(compute, 60);
    return () => {
      window.removeEventListener("resize", compute);
      clearTimeout(t);
    };
  }, []);

  // Normalize: always stream for all providers (streaming-only mode)
  const effectiveStreaming = true;
  const modelToUse =
    (model || "").trim() ||
    (provider === "openai" ? "gpt-4o-mini" : "llama3:8b");

  // Removed status pill/label per design simplification request

  // ---- Streaming helpers ----
  function parsePayload(payload: string): { piece: string; done: boolean } {
    if (payload === "[DONE]") return { piece: "", done: true };
    try {
      const obj = JSON.parse(payload);
      // Surface server-side error tokens
      if (obj && typeof obj.error === "string") {
        return {
          piece: `⚠️ ${obj.error}: ${obj.detail || ""}`.trim(),
          done: false,
        };
      }
      // If server signals a cache-only hit with no content, consume it silently
      if (
        obj &&
        obj.cache_hit &&
        !obj.token &&
        !obj.delta &&
        !obj.content &&
        !(obj.choices && obj.choices.length)
      ) {
        try {
          console.debug("[stream] cache_hit metadata received", obj);
        } catch (e) {}
        return { piece: "", done: false };
      }
      if (typeof obj.token === "string") return { piece: obj.token, done: false };
      if (obj.done === true) return { piece: "", done: true };
      const piece =
        obj.delta?.content ?? obj.choices?.[0]?.delta?.content ?? obj.choices?.[0]?.text ?? obj.content ?? "";
      return { piece: piece || "", done: false };
    } catch {
      // Payload couldn't be parsed as pure JSON. It's possible the server
      // emitted a JSON metadata object followed immediately by human-facing
      // text in the same data frame, for example:
      //   {"cache_hit":true}Let's get started! 😊
      // In that case we want to consume the JSON metadata and return only
      // the trailing text. Attempt to extract a leading JSON object if the
      // payload starts with '{'. This is a best-effort parse that handles
      // nested braces and strings.
      const trimmed = payload;
      if (trimmed && trimmed[0] === "{") {
        let depth = 0;
        let inString = false;
        let escapeNext = false;
        let endIndex = -1;
        for (let i = 0; i < trimmed.length; i++) {
          const ch = trimmed[i];
          if (inString) {
            if (escapeNext) {
              escapeNext = false;
            } else if (ch === "\\") {
              escapeNext = true;
            } else if (ch === '"') {
              inString = false;
            }
          } else {
            if (ch === '"') {
              inString = true;
            } else if (ch === '{') {
              depth++;
            } else if (ch === '}') {
              depth--;
              if (depth === 0) {
                endIndex = i + 1;
                break;
              }
            }
          }
        }

        if (endIndex > 0) {
          const jsonPart = trimmed.slice(0, endIndex);
          const rest = trimmed.slice(endIndex).trimStart();
          try {
            const obj2 = JSON.parse(jsonPart);
            try {
              console.debug("[stream] leading metadata frame", obj2);
            } catch (e) {}
            // If metadata present but there's trailing text, return the text.
            // If trailing text is empty, return an empty piece so nothing is shown.
            if (rest.length === 0) return { piece: "", done: false };
            return { piece: rest, done: false };
          } catch {
            // fall through to returning the whole payload below
          }
        }
      }

      return { piece: payload, done: false };
    }
  }

  // Make stream helper accept POST (so we can send JSON history)
  async function streamFrom(url: string, init?: RequestInit) {
    const res = await fetch(url, {
      ...init,
      headers: { ...(init?.headers || {}), Accept: "text/event-stream" },
      signal: init?.signal,
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error(
        `${res.status} ${res.statusText}${text ? ` — ${text}` : ""}`
      );
    }
    if (!res.body) throw new Error("No response body");

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = "";
    let started = false;

    const streamId = crypto.randomUUID();
    console.debug("[streamFrom] start", { url, streamId });
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });

      const lines = buf.split(/\r?\n/);
      buf = lines.pop() ?? "";

      for (let line of lines) {
        line = line.trim();
        if (!line || !line.startsWith("data:")) continue;

        const payload = line.replace(/^data:\s*/, "").trim();
        if (!payload) continue;

        const { piece, done: isDone } = parsePayload(payload);

        if (isDone) {
          // close streaming flag
          onMessagesChange((m) => {
            const last = m[m.length - 1];
            if (last?.meta?.streaming) {
              return [
                ...m.slice(0, -1),
                { ...last, meta: { ...last.meta, streaming: false } },
              ];
            }
            return m;
          });
          continue;
        }

        if (!piece) continue;

        onMessagesChange((m) => {
          const last = m[m.length - 1];
          if (
            started &&
            last &&
            last.role === "assistant" &&
            last.meta?.streaming
          ) {
            // Debug: appending to existing assistant message in stream
            try {
              console.debug("[streamFrom] append", {
                streamId,
                pieceLength: piece.length,
              });
            } catch (e) {}
            return [
              ...m.slice(0, -1),
              { ...last, content: last.content + piece },
            ];
          }
          started = true;
          // Debug: creating new assistant message from stream
          try {
            console.debug("[streamFrom] newMessage", {
              streamId,
              firstPiece: piece.slice(0, 80),
            });
          } catch (e) {}
          return [
            ...m,
            {
              id: crypto.randomUUID(),
              role: "assistant",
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
        return [
          ...m.slice(0, -1),
          { ...last, meta: { ...last.meta, streaming: false } },
        ];
      }
      return m;
    });
    console.debug("[streamFrom] end", { url, streamId });
  }

  

  const stopGeneration = () => {
    // Abort any pending fetch/stream
    try {
      abortControllerRef.current?.abort();
    } catch (e) {
      // ignore
    }
    abortControllerRef.current = null;
    // Mark any streaming assistant message as not streaming
    onMessagesChange((m) => {
      const last = m[m.length - 1];
      if (last?.meta?.streaming) {
        // keep content but mark streaming false
        return [
          ...m.slice(0, -1),
          { ...last, meta: { ...last.meta, streaming: false } },
        ];
      }
      return m;
    });
    setThinking(false);
  };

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
      setShowTopFade(el.scrollTop > 8);
      // Proportional thumb calc
      const scrollH = el.scrollHeight;
      const viewH = el.clientHeight;
      const overflow = scrollH - viewH;
      if (overflow > 4) {
        const trackSpace = viewH - FIXED_THUMB_HEIGHT;
        const ratio = overflow > 0 ? el.scrollTop / overflow : 0;
        setThumbTop(trackSpace * ratio);
        if (!showThumb) setShowThumb(true);
        if (hideThumbTimerRef.current) clearTimeout(hideThumbTimerRef.current);
        hideThumbTimerRef.current = setTimeout(() => setShowThumb(false), 900);
      } else {
        setShowThumb(false);
      }
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    // run once to initialize state
    onScroll();
    return () => {
      el.removeEventListener("scroll", onScroll);
      if (hideThumbTimerRef.current) clearTimeout(hideThumbTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    if (!stickToBottomRef.current) return;

    const now = performance.now();
    const isStreaming =
      thinking || (messages.at(-1) as any)?.meta?.streaming === true;

    // During streaming keep immediate to avoid lag; after completion smooth scroll to final position
    const throttleMs = isStreaming ? 100 : 0;
    if (now - lastScrollAtRef.current < throttleMs) return;
    lastScrollAtRef.current = now;

    if (isStreaming) {
      // direct jump (less jank accumulating fractional smoothing while tokens arrive)
      el.scrollTop = el.scrollHeight;
    } else {
      // smooth finalize scroll for mobile-like feel
      try {
        el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
      } catch {
        el.scrollTop = el.scrollHeight;
      }
    }
  }, [messages, thinking]);

  const send = async (taskOrText?: Task | string) => {
    try {
      if (!selectedCase) {
        alert("Pick an alert first");
        return;
      }

      // Recognize task keys (so quick actions aren't echoed)
      const TASK_KEYS = [
        "summarize",
        "next_best_action",
        "explain_score",
        "draft_sar",
        "compliance_checklist",
        "free_chat",
      ] as const;
      type TaskKey = (typeof TASK_KEYS)[number];
      const isTaskKey = (v: unknown): v is TaskKey =>
        typeof v === "string" &&
        (TASK_KEYS as readonly string[]).includes(v as string);

      let task: Task | undefined;
      let userText = "";

      if (typeof taskOrText === "string") {
        if (isTaskKey(taskOrText)) {
          task = taskOrText as Task; // treat as task (no echo)
        } else {
          userText = taskOrText; // free text
        }
      } else if (taskOrText) {
        task = taskOrText as Task;
      }

      // If typed text (no explicit task), route to free_chat
      const effectiveTask: Task = (task || "free_chat") as Task;

      const content = userText || (task ? `▶ ${taskLabel(task)}` : input);
      if (!content.trim()) return;

      // Build history INCLUDING the user message we're about to add
      const userMsg: Message = {
        id: crypto.randomUUID(),
        role: "user",
        content,
      };
      const convo = [...messages, userMsg];
      const historyForApi = convo.slice(-HISTORY_WINDOW).map((m) => ({
        role: m.role,
        content: m.content,
      }));

      // Compute a simple greeted flag: true if any assistant turn in the window
      // contains a greeting like "hi", "hello", "hey", etc.
      const greeted = historyForApi.some(
        (h) =>
          h.role === "assistant" &&
          /\b(hi|hello|hey|greetings|good\s+(morning|afternoon|evening))\b/i.test(
            h.content
          )
      );

      // Push user message to UI
      onMessagesChange((m) => [...m, userMsg]);
      setInput("");

      const start = performance.now();
      setThinking(true);

      // create an abort controller for this generation (streaming or not)
      // if a previous controller exists, abort it first to avoid race conditions
      try {
        abortControllerRef.current?.abort();
      } catch {}
      const controller = new AbortController();
      abortControllerRef.current = controller;

      // Streaming-only path
      // Add cache-bypass signals so the server is instructed to perform a
      // fresh model call rather than returning a cached result. We include
      // unique request_id and timestamp for robust cache key divergence.
      await streamFrom(`${API_BASE}/stream`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          // Standard cache-control headers (helpful for some proxies)
          "Cache-Control": "no-cache, no-store, must-revalidate",
          Pragma: "no-cache",
          // Application-level hint the server can check
          "X-Skip-Cache": "1",
        },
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
          // Unique per-request nonce to avoid accidental cache hits
          request_id: crypto.randomUUID(),
          request_ts: Date.now(),
          // Explicit flag servers can use to force a fresh model invocation
          force_fresh: true,
        }),
        signal: controller.signal,
      });

      setLatency(Math.round(performance.now() - start));
    } catch (e: any) {
      // Handle aborts gracefully (user-initiated stop)
      if (
        e &&
        ((e as any).name === "AbortError" ||
          (e as any).message === "The user aborted a request.")
      ) {
        // Do NOT append a special assistant message; instead mark any
        // existing streaming assistant message as finished and keep its content.
        onMessagesChange((m) => {
          const last = m[m.length - 1];
          if (last?.meta?.streaming) {
            return [
              ...m.slice(0, -1),
              { ...last, meta: { ...last.meta, streaming: false } },
            ];
          }
          return m;
        });
      } else {
        onMessagesChange((m) => [
          ...m,
          {
            id: crypto.randomUUID(),
            role: "assistant",
            content: `⚠️ ${e?.message || String(e)}`,
          },
        ]);
      }
    } finally {
      setThinking(false);
      // clear controller after completion
      abortControllerRef.current = null;
    }
  };

  // Infer contextual suggested actions from assistant message text.
  // Returns an array of objects { task?: Task, label: string } where task is a known task key
  // if we can map it, otherwise task is undefined and label is a free-form instruction.
  function inferActionsFromText(text: string) {
    const suggestions: { task?: Task; label: string }[] = [];
    if (!text || !text.trim()) return suggestions;
    const lc = text.toLowerCase();

    // If the model explicitly mentions score / risk, suggest explain/analysis actions
    if (/(fraud score|risk score|score:|risk:|model assigned score|fraud_score|fraud score:)/i.test(lc)) {
      suggestions.push({ task: "explain_score", label: taskLabel("explain_score") });
      suggestions.push({ task: "next_best_action", label: taskLabel("next_best_action") });
    }

    // Transaction anomaly / history suggestions
    if (/(anomal|unusual|pattern|velocity|prior disputes|prior transactions|linked case|linked cases|repeat|repeat transaction)/i.test(lc)) {
      suggestions.push({ task: "next_best_action", label: "Review prior transaction history" });
    }

    // SAR / regulatory mentions
    if (/(sar|suspicious activity report|file a sar|bsa|kyc|reg)/i.test(lc)) {
      suggestions.push({ task: "draft_sar", label: taskLabel("draft_sar") });
      suggestions.push({ task: "compliance_checklist", label: taskLabel("compliance_checklist") });
    }

    // If the assistant already provided a clear recommendation, add a 'take action' option
    if (/recommend(ed|ation)?|recommendation|suggest/i.test(lc)) {
      suggestions.push({ task: "next_best_action", label: taskLabel("next_best_action") });
    }

    // Remove duplicate labels (preserve first occurrence)
    const seen = new Set<string>();
    const unique = [] as typeof suggestions;
    for (const s of suggestions) {
      if (!seen.has(s.label)) {
        seen.add(s.label);
        unique.push(s);
      }
    }
    return unique;
  }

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

  // Notify parent that ChatWindow is ready after initial mount and a short settle
  useEffect(() => {
    try {
      const t = setTimeout(() => {
        onReady?.();
      }, 250);
      return () => clearTimeout(t);
    } catch (e) {
      // ignore
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      ref={rootRef}
      className="flex flex-col min-h-0 min-w-0 px-4 md:px-6 pt-4 md:pt-6 bg-white dark:bg-gray-900 rounded-2xl border border-[#d5dbe9] dark:border-gray-800 overflow-hidden"
      style={fixedHeight ? { height: fixedHeight } : undefined}
    >
      {/* Internal Header (moved from page) */}
      <div
        className="relative flex items-center justify-center mb-3 mt-0 border border-gray-200 dark:border-gray-700 rounded-lg p-2"
        style={{ background: "#e9e9e980" }}
      >
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to dashboard"
            className="absolute left-3 top-1/2 -translate-y-1/2 inline-flex items-center gap-1 text-sm text-gray-600 dark:text-gray-300 hover:text-gray-900 focus:outline-none"
          >
            <svg
              className="w-5 h-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden
            >
              <polyline points="15 18 9 12 15 6" />
            </svg>
            <span className="opacity-70 text-[11px] leading-4">Dashboard</span>
          </button>
        )}
        <h3 className="text-sm font-semibold text-gray-800 dark:text-gray-100 truncate px-2">
          {title ? `Copilot Chat - ${title}` : "Copilot Chat"}
        </h3>
      </div>
      {/* Messages area (flex-based) */}
      <div className="flex-1 min-h-0 flex flex-col relative">
        <div
          ref={listRef}
          className="flex-1 min-h-0 overflow-auto flex flex-col gap-3 p-0 pt-0 bg-transparent scrollbar-none"
          style={{
            paddingBottom: "var(--chat-composer-height, 96px)",
            WebkitOverflowScrolling: "touch",
            // Force a stable scrollbar gutter to avoid layout shifts when
            // scrollbars appear/disappear, and provide compositing hints to
            // reduce repaints during frequent content appends (streaming).
            scrollbarGutter: "stable",
            willChange: "transform",
            transform: "translateZ(0)",
          } as React.CSSProperties}
        >
          {messages.map((m) => {
            // Attempt to extract structured suggested actions from the message content.
            // We support two lightweight metadata conventions emitted by model/providers:
            // 1) A trailing ```json``` fenced block containing {"suggested_actions": [...]}.
            // 2) A trailing raw JSON object starting on its own line like "\n{"suggested_actions":...}".
            // If found we remove the metadata from the rendered message and expose the actions.
            let displayContent = m.content || "";
            let suggestedActions: Task[] | undefined = undefined;

            try {
              const trimmed = (m.content || "").trimEnd();
              // 1) ```json``` fence
              const fenceIdx = trimmed.lastIndexOf('```json');
              if (fenceIdx !== -1) {
                const afterFence = trimmed.slice(fenceIdx + '```json'.length);
                const endFence = afterFence.lastIndexOf('```');
                if (endFence !== -1) {
                  const jsonText = afterFence.slice(0, endFence).trim();
                  const parsed = JSON.parse(jsonText);
                  if (parsed && Array.isArray(parsed.suggested_actions)) {
                    suggestedActions = parsed.suggested_actions as Task[];
                    displayContent = trimmed.slice(0, fenceIdx).trimEnd();
                  }
                }
              }

              // 2) trailing raw JSON object
              if (!suggestedActions) {
                // find last lone '{' that starts a JSON object near the end
                const lastBrace = trimmed.lastIndexOf('\n{');
                if (lastBrace !== -1) {
                  const maybeJson = trimmed.slice(lastBrace + 1).trim();
                  try {
                    const parsed2 = JSON.parse(maybeJson);
                    if (parsed2 && Array.isArray(parsed2.suggested_actions)) {
                      suggestedActions = parsed2.suggested_actions as Task[];
                      displayContent = trimmed.slice(0, lastBrace).trimEnd();
                    }
                  } catch (e) {
                    // not JSON, ignore
                  }
                }
              }
            } catch (e) {
              // ignore parse errors and fall back to raw content
            }

            // Heuristic inference: only infer suggestions after the message has finished streaming.
            let inferred: { task?: Task; label: string }[] | undefined = undefined;
            try {
              // Only infer when the assistant message is not streaming (finalized)
              const isStreaming = !!(m.meta && (m.meta as any).streaming);
              if (!suggestedActions && !isStreaming) {
                inferred = inferActionsFromText(displayContent);
              }
            } catch (e) {
              // ignore
            }

            return (
              <React.Fragment key={m.id}>
                <div
                  className={
                    m.role === "user"
                      ? "self-end text-gray-900 dark:text-gray-100 rounded-3xl px-5 py-3 max-w-[85%] whitespace-pre-wrap chat-message"
                      : "self-stretch w-full bg-transparent text-gray-900 dark:text-gray-100 px-1 sm:px-2 py-3 chat-message"
                  }
                  style={m.role === "user" ? { background: "#e9e9e980" } : undefined}
                >
              {m.role === "assistant" ? (
                <div
                  className="prose prose-sm leading-relaxed max-w-none prose-headings:mt-3 prose-p:my-2 prose-ul:my-2 prose-ol:my-2 prose-li:my-1 prose-strong:font-semibold prose-pre:whitespace-pre-wrap prose-pre:break-words prose-code:px-1 prose-code:py-0.5 prose-code:bg-gray-100 prose-code:rounded"
                >
                      <ReactMarkdown remarkPlugins={[remarkGfm, remarkBreaks]}>
                        {displayContent}
                      </ReactMarkdown>
                      {/* Render suggested action buttons if present (explicit or inferred).
                          Buttons only show when the message is fully streamed (not meta.streaming). */}
                      {((suggestedActions && suggestedActions.length > 0) || (inferred && inferred.length > 0)) && !((m.meta as any)?.streaming) && (
                        <div className="mt-3 flex flex-wrap gap-2">
                          {/* Explicit suggestions (model-provided task keys or labels) */}
                          {(suggestedActions || []).map((t) => {
                            // t may be a task key string; prefer mapping to known Task label
                            const label = taskLabel((t as unknown) as Task) || String(t);
                            const taskKey = (['summarize','next_best_action','explain_score','draft_sar','compliance_checklist'] as string[]).includes(t)
                              ? (t as Task)
                              : undefined;
                            return (
                              <button
                                key={`explicit-${t}`}
                                onClick={() => (taskKey ? send(taskKey) : send(String(t)))}
                                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-sm font-medium bg-gray-100 dark:bg-gray-800 text-gray-800 dark:text-gray-100 hover:bg-gray-200 dark:hover:bg-gray-700 transition"
                              >
                                {label}
                              </button>
                            );
                          })}

                          {/* Inferred suggestions based on content */}
                          {(inferred || []).map((s) => (
                            <button
                              key={`inferred-${s.label}`}
                              onClick={() => (s.task ? send(s.task) : send(s.label))}
                              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-sm font-medium bg-white/90 dark:bg-gray-800/80 text-gray-800 dark:text-gray-100 hover:bg-gray-100 dark:hover:bg-gray-700 transition ring-1 ring-gray-200/50"
                            >
                              {s.label}
                            </button>
                          ))}
                        </div>
                      )}
                </div>
              ) : (
                <span>{m.content}</span>
              )}
                </div>
              </React.Fragment>
            );
          })}
          {thinking &&
            !(
              messages.length > 0 &&
              (messages[messages.length - 1] as any)?.meta?.streaming
            ) && (
              <div className="self-stretch w-full bg-transparent text-gray-900 dark:text-gray-100 px-1 sm:px-2 py-3">
                <TypingDots />
              </div>
            )}
        </div>
      </div>

      {/* Composer with inline model selector (ChatGPT-style) */}
  <div className="mt-0 sticky bottom-6 z-40" ref={composerRef}>
        <div className="flex items-stretch gap-2 p-1.5 rounded-full bg-white/90 dark:bg-gray-800/90 backdrop-blur supports-[backdrop-filter]:bg-white/60 dark:supports-[backdrop-filter]:bg-gray-800/60 border border-gray-200 dark:border-gray-700">
          {/* Provider/Model trigger */}
          <button
            type="button"
            onClick={() => setShowModelMenu((s) => !s)}
            className="flex items-center gap-1.5 pl-3 pr-3 h-9 rounded-full bg-gray-100 dark:bg-gray-700 text-xs font-medium text-gray-700 dark:text-gray-200 hover:bg-gray-200 dark:hover:bg-gray-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            aria-haspopup="true"
            aria-expanded={showModelMenu}
          >
            <span className="hidden sm:inline">{providerLabel[provider]}</span>
            <span className="font-semibold truncate max-w-[5.5rem] sm:max-w-[7rem]">
              {modelToUse}
            </span>
            <svg
              className="w-3.5 h-3.5 opacity-70"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
            >
              <path
                d="M6 8l4 4 4-4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") send(input);
            }}
            placeholder={
              selectedCase
                ? `Message about ${selectedCase.alert_id || selectedCase.case_id}…`
                : "Pick an alert to start…"
            }
            disabled={!selectedCase}
            className="flex-1 bg-transparent focus:outline-none text-gray-900 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-400 text-sm font-normal leading-6 px-1 disabled:opacity-60"
          />
          <div className="flex items-center pr-1">
            {thinking ? (
              <button
                onClick={stopGeneration}
                aria-label="Stop generation"
                title="Stop"
                className="h-9 w-9 inline-flex items-center justify-center rounded-full bg-red-500 text-white shadow-sm hover:brightness-95 active:scale-95 transition"
              >
                <svg
                  className="w-4 h-4"
                  viewBox="0 0 24 24"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                  aria-hidden="true"
                >
                  <rect
                    x="6"
                    y="6"
                    width="12"
                    height="12"
                    rx="2"
                    fill="currentColor"
                  />
                </svg>
              </button>
            ) : (
              <button
                onClick={() => send(input)}
                disabled={!selectedCase}
                aria-label="Send message"
                title="Send message"
                className="h-9 w-9 inline-flex items-center justify-center rounded-full bg-gradient-to-r from-blue-600 via-indigo-500 to-purple-500 text-white px-2 text-sm font-semibold shadow-sm hover:shadow-md hover:brightness-110 active:scale-95 transition disabled:opacity-60"
              >
                <svg
                  className="w-4 h-4"
                  viewBox="0 0 24 24"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                  aria-hidden="true"
                >
                  <path
                    d="M2 21L23 12L2 3V10L17 12L2 14V21Z"
                    fill="currentColor"
                  />
                </svg>
                <span className="sr-only">Send</span>
              </button>
            )}
          </div>
        </div>

        {showModelMenu && (
          <div className="absolute left-0 bottom-full mb-2 w-[min(480px,100%)] z-50 rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 shadow-xl p-3 animate-in fade-in slide-in-from-bottom-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Providers */}
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-2">
                  Provider
                </div>
                <ul className="space-y-1">
                  {(["ollama", "openai"] as Provider[]).map((p) => (
                    <li key={p}>
                      <button
                        type="button"
                        onClick={() => {
                          onProviderChange?.(p);
                          setShowModelMenu(true);
                        }}
                        className={`w-full text-left px-3 py-2 rounded-lg text-sm font-medium transition ${p === provider ? "bg-blue-600 text-white shadow-sm" : "hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200"}`}
                      >
                        {providerLabel[p]}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
              {/* Models */}
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-2 flex items-center justify-between">
                  <span>Model</span>
                  <span className="text-[10px] font-normal opacity-70">
                    {providerLabel[provider]}
                  </span>
                </div>
                <ul className="space-y-1 max-h-56 overflow-auto pr-1 custom-scrollbar">
                  {PROVIDER_MODELS[provider].length === 0 && (
                    <li className="text-xs text-gray-500 dark:text-gray-400 px-2 py-1">
                      No models list
                    </li>
                  )}
                  {PROVIDER_MODELS[provider].map((m) => (
                    <li key={m}>
                      <button
                        type="button"
                        onClick={() => {
                          onModelChange?.(m);
                          setShowModelMenu(false);
                        }}
                        className={`w-full text-left px-3 py-2 rounded-lg text-sm font-medium transition ${m === model ? "bg-blue-50 text-blue-700 dark:bg-blue-900/40 dark:text-blue-200 ring-1 ring-blue-400/40" : "hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200"}`}
                      >
                        {m}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
            <div className="mt-3 flex items-center justify-between px-1">
              <div className="flex items-center gap-2 text-[11px] text-gray-500 dark:text-gray-400">
                <span className="inline-block w-2 h-2 rounded-full bg-emerald-500"></span>
                <span>Ready</span>
              </div>
              <button
                type="button"
                onClick={() => setShowModelMenu(false)}
                className="text-xs font-medium text-gray-600 dark:text-gray-300 hover:underline"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
});

export default ChatWindow;
