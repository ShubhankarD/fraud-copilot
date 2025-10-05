"use client";

import React, { useEffect, useRef, useState, useMemo } from "react";
import MaterialIcon, { ICON_KEYS } from "@/components/MaterialIcon";
import IconBadge from "@/components/IconBadge";
import ChatWindow, { ChatWindowHandle } from "../../components/ChatWindow";
import HeaderBar from "../../components/HeaderBar";
import PageLayout from "../../components/PageLayout";
import SidebarBody from "../../components/layout/SidebarBody";
import FlexFillColumn from "@/components/layout/FlexFillColumn";
import { CaseRow, Provider, Task, Message } from "../../lib/types";
import QuickActions from "@/components/QuickActions";
import { KpiMetrics, MetricConfig } from "@/components/KpiCards";
import { useRequireAuth } from "@/lib/useRequireAuth";
import { logout as apiLogout, me as apiMe } from "@/lib/auth";
import { useRouter, useSearchParams } from "next/navigation";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE || "http://localhost:8001";

export default function Page() {
  const ready = useRequireAuth();
  if (!ready) return null;
  return <AppShell />;
}

function AppShell() {
  const [cases, setCases] = useState<CaseRow[]>([]);
  const [selected, setSelected] = useState<CaseRow | undefined>(undefined);
  const searchParams = useSearchParams();
  const autoTaskRef = useRef<{ alert?: string; task?: string } | null>(null);

  const normalizeStatus = (
    s?: string
  ): "open" | "pending_review" | "closed" | "unknown" => {
    const raw = (s || "").toString().toLowerCase().trim();
    if (!raw) return "open";
    if (
      raw.includes("closed") ||
      raw.includes("resolved") ||
      raw.includes("complete")
    )
      return "closed";
    if (
      raw.includes("pending") ||
      raw.includes("review") ||
      raw.includes("in_review") ||
      raw.includes("under review") ||
      raw.includes("under_review")
    )
      return "pending_review";
    if (raw.includes("open") || raw.includes("new") || raw.includes("active"))
      return "open";
    return "unknown";
  };

  const [provider, setProvider] = useState<Provider>("ollama");
  const [model, setModel] = useState<string>("llama3:8b");
  const [streaming, setStreaming] = useState<boolean>(true);

  const [chats, setChats] = useState<Record<string, Message[]>>({});
  const chatRef = useRef<ChatWindowHandle>(null);

  useEffect(() => {
    if (provider === "openai") {
      setModel((m) => m?.trim() || "gpt-4o-mini");
      setStreaming(true);
    } else if (provider === "ollama") {
      setModel((m) => m?.trim() || "llama3:8b");
      setStreaming(true);
    } else {
      setModel("");
      setStreaming(false);
    }
  }, [provider]);

  useEffect(() => {
    fetch(`${API_BASE}/cases/my`, { credentials: "include" })
      .then((r) => r.json())
      .then(setCases)
      .catch(() => {});
    fetch(`${API_BASE}/auth/my-cases-count`, { credentials: "include" })
      .then((r) => r.json())
      .then(() => {})
      .catch(() => {});
  }, []);

  useEffect(() => {
    const alertParam = searchParams.get("alert");
    const taskParam = searchParams.get("task") as Task | null;

    if (alertParam && cases && cases.length > 0) {
      const found = cases.find((c) => (c.alert_id || c.case_id) === alertParam);
      if (found) setSelected(found);
    } else {
      try {
        const raw = localStorage.getItem("copilot.openAlert");
        if (raw) {
          const payload = JSON.parse(raw || "{}");
          const alert = payload?.alert;
          localStorage.removeItem("copilot.openAlert");
          if (alert && cases && cases.length > 0) {
            const found = cases.find(
              (c) => (c.alert_id || c.case_id) === alert
            );
            if (found) setSelected(found);
          }
        }
      } catch {}
    }

    if (taskParam && chatRef.current && (selected || alertParam)) {
      const currentAlert =
        alertParam || selected?.alert_id || selected?.case_id || "";
      const last = autoTaskRef.current;
      if (!(last && last.alert === currentAlert && last.task === taskParam)) {
        const sessionKey = `copilot.autoRun:${currentAlert}:${taskParam}`;
        const already =
          typeof window !== "undefined" && sessionStorage.getItem(sessionKey);
        if (!already) {
          setTimeout(() => {
            chatRef.current?.runTask(taskParam);
            autoTaskRef.current = { alert: currentAlert, task: taskParam };
            try {
              sessionStorage.setItem(sessionKey, "1");
            } catch {}
            try {
              const u = new URL(window.location.href);
              u.searchParams.delete("task");
              window.history.replaceState({}, "", u.toString());
            } catch {}
          }, 300);
        }
      }
    }
  }, [searchParams, cases, selected]);

  const activeCaseId = selected?.alert_id || selected?.case_id;
  const activeMessages: Message[] = activeCaseId
    ? (chats[activeCaseId] ?? [])
    : [];
  const setActiveMessages: React.Dispatch<React.SetStateAction<Message[]>> = (
    update
  ) => {
    if (!activeCaseId) return;
    setChats((prev) => {
      const current = prev[activeCaseId] ?? [];
      const next =
        typeof update === "function"
          ? (update as (m: Message[]) => Message[])(current)
          : update;
      return { ...prev, [activeCaseId]: next };
    });
  };

  const toggleDarkMode = () =>
    document.documentElement.classList.toggle("dark");
  const [currentUser, setCurrentUser] = useState<{
    id: number;
    email: string;
    roles?: string[];
  } | null>(null);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const u = await apiMe();
        if (mounted) setCurrentUser(u);
      } catch {
        if (mounted) setCurrentUser(null);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const doLogout = async () => {
    await apiLogout();
    window.location.href = "/login";
  };

  const [headerSearch, setHeaderSearch] = useState("");
  const router = useRouter();

  useEffect(() => {
    if (!selected && cases.length > 0) {
      setSelected((prev) => prev ?? cases[0]);
    }
  }, [cases, selected]);

  const fraudScores = useMemo(
    () =>
      cases
        .map((c) => c.fraud_score)
        .filter((v): v is number => typeof v === "number" && !isNaN(v)),
    [cases]
  );

  const fraudPercentiles = useMemo(() => {
    if (fraudScores.length < 8) return null;
    const sorted = [...fraudScores].sort((a, b) => a - b);
    const pct = (p: number) => {
      if (sorted.length === 0) return undefined;
      const idx = (sorted.length - 1) * p;
      const lo = Math.floor(idx);
      const hi = Math.ceil(idx);
      if (lo === hi) return sorted[lo];
      const w = idx - lo;
      return sorted[lo] * (1 - w) + sorted[hi] * w;
    };
    return { p60: pct(0.6) ?? 0, p90: pct(0.9) ?? 0 };
  }, [fraudScores]);

  const fraudToneInfo = useMemo(() => {
    const fs = selected?.fraud_score;
    if (fs == null || isNaN(fs))
      return { tone: "neutral" as const, subtitle: undefined };
    if (fraudPercentiles) {
      if (fs >= fraudPercentiles.p90)
        return { tone: "high" as const, subtitle: "High Risk (top 10%)" };
      if (fs >= fraudPercentiles.p60)
        return { tone: "medium" as const, subtitle: "Elevated (top 40%)" };
      return { tone: "low" as const, subtitle: "Lower Risk" };
    }
    if (fs >= 75) return { tone: "high" as const, subtitle: "High Risk" };
    if (fs >= 40) return { tone: "medium" as const, subtitle: "Elevated" };
    return { tone: "low" as const, subtitle: "Low Risk" };
  }, [selected?.fraud_score, fraudPercentiles]);

  const selectedAmount = useMemo(() => {
    if (selected && typeof selected.amount_usd === "number") {
      try {
        return new Intl.NumberFormat("en-US", {
          style: "currency",
          currency: "USD",
        }).format(selected.amount_usd);
      } catch {
        return `$${selected.amount_usd}`;
      }
    }
    return "—";
  }, [selected?.amount_usd]);

  const caseMetrics = useMemo<MetricConfig[]>(
    () => [
      {
        key: "fraud_score",
        label: "Score",
        value:
          selected && typeof selected.fraud_score === "number"
            ? Math.round(selected.fraud_score)
            : "—",
        icon: (
          <MaterialIcon
            name={ICON_KEYS.SCORE}
            variant="rounded"
            className="text-2xl"
            aria-hidden
          />
        ),
        tone: fraudToneInfo.tone,
        title: "Fraud score for selected alert",
      },
      {
        key: "prior_disputes",
        label: "Disputes",
        value: selected?.prior_disputes ?? 0,
        icon: (
          <MaterialIcon
            name={ICON_KEYS.DISPUTE}
            variant="rounded"
            className="text-2xl"
            aria-hidden
          />
        ),
        tone: (selected?.prior_disputes ?? 0) > 0 ? "high" : "low",
        title: "Prior disputes count",
      },
      {
        key: "product",
        label: "Product",
        value: selected?.product ?? "—",
        icon: (
          <MaterialIcon
            name={ICON_KEYS.PRODUCT}
            variant="rounded"
            className="text-2xl"
            aria-hidden
          />
        ),
        tone: "neutral",
        title: "Product",
      },
      {
        key: "amount",
        label: "Amount",
        value: selectedAmount,
        icon: (
          <MaterialIcon
            name={ICON_KEYS.AMOUNT}
            variant="rounded"
            className="text-2xl"
            aria-hidden
          />
        ),
        tone:
          selected &&
          typeof selected.amount_usd === "number" &&
          selected.amount_usd > 1000
            ? "high"
            : "neutral",
        title: "Transaction amount",
      },
    ],
    [selected, selectedAmount, fraudToneInfo]
  );

  // ---------- Build main & sidebar content (for SidebarBody) ----------
  const main = (
  <FlexFillColumn className="rounded-none p-0 h-full">
      <div className="shrink-0">
        <KpiMetrics metrics={caseMetrics} />
      </div>
      <div className="flex-1 min-h-0 flex">
        <div className="flex flex-col flex-1 min-h-0">
          <ChatWindow
          ref={chatRef}
          selectedCase={selected}
          provider={provider}
          model={model}
          streaming={streaming}
          messages={activeMessages}
          onMessagesChange={setActiveMessages}
          onProviderChange={(p) => setProvider(p)}
          onModelChange={(m) => setModel(m)}
          title={
            selected ? `${selected.alert_id || selected.case_id}` : "Conversation"
          }
          onBack={() => router.push("/dashboard")}
          onReady={() => {
            try {
              const alertParam = searchParams.get("alert");
              const taskKey = "summarize";
              const currentAlert =
                alertParam || selected?.alert_id || selected?.case_id || "";
              if (!currentAlert) return;
              const sessionKey = `copilot.autoRun:${currentAlert}:${taskKey}`;
              const already =
                typeof window !== "undefined" &&
                sessionStorage.getItem(sessionKey);
              if (!already) {
                setTimeout(() => {
                  console.info(
                    "[onReady] triggering summarize for",
                    currentAlert
                  );
                  chatRef.current?.runTask(taskKey as Task);
                  try {
                    sessionStorage.setItem(sessionKey, "1");
                  } catch {}
                }, 250);
              }
            } catch {}
          }}
          />
        </div>
      </div>
    </FlexFillColumn>
  );

  const sidebar = (
    <div className="flex flex-col gap-section-gap">
      <div className="p-4 rounded-2xl bg-white shadow-sm dark:bg-gray-800/80 border border-gray-200 dark:border-gray-700">
        <h3 className="font-semibold mb-3 text-gray-800 dark:text-gray-100">
          Quick Actions
        </h3>
        <QuickActions
          onRun={(task) => {
            if (!selected && cases.length > 0) {
              setSelected(cases[0]);
              setTimeout(() => chatRef.current?.runTask(task), 200);
              return;
            }
            chatRef.current?.runTask(task);
          }}
        />
      </div>

      {/* Reserved / future side panels */}
      <div className="rounded-2xl border border-dashed border-gray-300 dark:border-gray-700 text-xs text-gray-500 dark:text-gray-400 p-3">
        <div className="opacity-60">Side panel space</div>
      </div>
    </div>
  );

  return (
    <PageLayout
      backgroundVariant="blue-split-h" // horizontal split (30% top / 70% bottom)
      contentClassName="p-6 md:p-10 pt-0 md:pt-0"
      header={
        <HeaderBar
          currentUser={currentUser}
          searchValue={headerSearch}
          onSearchChange={setHeaderSearch}
          onLogoClick={() => (window.location.href = "/")}
          onAdminClick={() => (window.location.href = "/admin")}
          onToggleDarkMode={toggleDarkMode}
          onLogout={doLogout}
          showSearch={false}
        />
      }
    >
      <SidebarBody
        // Centers the main column and places the sidebar to its right on md+
        main={main}
        sidebar={sidebar}
        mainWidthClassName="w-full md:max-w-[740px] min-w-0"
      />
    </PageLayout>
  );
}
