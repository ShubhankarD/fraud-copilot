'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import ProportionalSplit from '../components/ProportionalSplit';
import Sidebar from '../components/Sidebar';
import CaseSnapshot from '../components/CaseSnapshot';
import ChatWindow, { ChatWindowHandle } from '../components/ChatWindow';
import { CaseRow, Provider, Task, Message } from '../lib/types';
import { isAuthed, logout } from '../lib/demoAuth';
import { useRequireAuth } from '@/lib/useRequireAuth';
import { logout as apiLogout, me as apiMe } from '@/lib/auth';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE || 'http://localhost:8001';

export default function Page() {
  const ready = useRequireAuth();
  const router = useRouter();
  useEffect(() => {
    if (ready) {
      // send user to the dashboard as the home page
      router.replace('/dashboard');
    }
  }, [ready, router]);
  // render nothing here; the dashboard is the app's home route
  return null;
}

/** All app hooks live here so their order never changes */
function AppShell() {
  const [cases, setCases] = useState<CaseRow[]>([]);
  const [selected, setSelected] = useState<CaseRow | undefined>(undefined);

  const [provider, setProvider] = useState<Provider>('ollama');
  const [model, setModel] = useState<string>('llama3:8b'); // default for ollama
  const [streaming, setStreaming] = useState<boolean>(true);

  const [chats, setChats] = useState<Record<string, Message[]>>({});
  const chatRef = useRef<ChatWindowHandle>(null);

  useEffect(() => {
    if (provider === 'openai') {
      setModel((m) => m?.trim() || 'gpt-4o-mini');
      setStreaming(true);
    } else if (provider === 'ollama') {
      setModel((m) => m?.trim() || 'llama3:8b');
      setStreaming(true);
    } else {
      setModel('');
      setStreaming(false);
    }
  }, [provider]);

  useEffect(() => {
    // fetch only cases assigned to the current user
    fetch(`${API_BASE}/cases/my`, { credentials: 'include' })
      .then((r) => r.json())
      .then(setCases)
      .catch(() => { });
    // fetch assigned count (safety)
    fetch(`${API_BASE}/auth/my-cases-count`, { credentials: 'include' })
      .then((r) => r.json())
      .then((j) => { /* noop; Sidebar will show list length */ })
      .catch(() => {});
  }, []);

  const activeCaseId = selected?.alert_id || selected?.case_id;
  const activeMessages: Message[] = activeCaseId ? chats[activeCaseId] ?? [] : [];
  const setActiveMessages: React.Dispatch<React.SetStateAction<Message[]>> = (update) => {
    if (!activeCaseId) return;
    setChats((prev) => {
      const current = prev[activeCaseId] ?? [];
      const next =
        typeof update === 'function'
          ? (update as (m: Message[]) => Message[])(current)
          : update;
      return { ...prev, [activeCaseId]: next };
    });
  };

  const toggleDarkMode = () => document.documentElement.classList.toggle('dark');
  const [currentUser, setCurrentUser] = useState<{ id: number; email: string; roles?: string[] } | null>(null);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const u = await apiMe();
        if (mounted) setCurrentUser(u);
      } catch (e) {
        if (mounted) setCurrentUser(null);
      }
    })();
    return () => { mounted = false; };
  }, []);

  const doLogout = async () => { await apiLogout(); window.location.href = '/login'; };

  return (
    <div className="h-screen flex flex-col bg-gradient-to-tr from-gray-50 via-gray-100 to-gray-200 text-gray-900 dark:bg-gray-900 dark:text-gray-100">
      {/* Header Bar */}
      <header className="flex items-center justify-between px-4 py-2 border-b bg-white dark:bg-gray-800 dark:border-gray-700 shadow-sm">
        <h1 className="text-xl font-bold bg-gradient-to-r from-blue-500 via-purple-500 to-pink-500 bg-clip-text text-transparent">
          Fraud Analyst Copilot
        </h1>
          <div className="flex items-center gap-2">
            {currentUser && Array.isArray(currentUser.roles) && currentUser.roles.includes('admin') && (
              <button
                onClick={() => { window.location.href = '/admin'; }}
                className="px-3 py-1.5 text-sm rounded border bg-white text-gray-700 hover:bg-gray-100 dark:bg-gray-700 dark:text-gray-200 dark:border-gray-600 dark:hover:bg-gray-600"
              >
                Admin
              </button>
            )}
            {currentUser && (
              <button
                onClick={() => { window.location.href = '/dashboard'; }}
                className="px-3 py-1.5 text-sm rounded border bg-white text-gray-700 hover:bg-gray-100 dark:bg-gray-700 dark:text-gray-200 dark:border-gray-600 dark:hover:bg-gray-600"
              >
                Dashboard
              </button>
            )}
          <div className="text-sm text-gray-600 mr-2">Assigned alerts: {cases.length}</div>
          <button
            onClick={toggleDarkMode}
            className="px-3 py-1.5 text-sm rounded border
                       bg-white text-gray-700 hover:bg-gray-100
                       dark:bg-gray-700 dark:text-gray-200 dark:border-gray-600 dark:hover:bg-gray-600"
          >
            Toggle Dark Mode
          </button>
          <button
            onClick={doLogout}
            className="px-3 py-1.5 text-sm rounded border
                       bg-white text-gray-700 hover:bg-gray-100
                       dark:bg-gray-700 dark:text-gray-200 dark:border-gray-600 dark:hover:bg-gray-600"
          >
            Logout
          </button>
        </div>
      </header>

      {/* Main area with proportional, draggable sidebars */}
      <div className="flex-1 min-h-0 p-4 pb-0 overflow-hidden">
        <ProportionalSplit
          sizes={[24, 52, 24]}     // ← left %, center %, right % (sum 100)
          minLeftPct={14}
          minRightPct={14}
          minMainPct={36}
          gutter={6}
          left={
            <div className="h-full min-h-0 overflow-y-auto overflow-x-hidden rounded">
              <Sidebar
                cases={cases}
                selectedCase={selected}
                onSelectCase={setSelected}
                provider={provider}
                setProvider={setProvider}
                model={model}
                setModel={setModel}
                streaming={streaming}
                setStreaming={setStreaming}
                onQuickAction={(task: Task) => chatRef.current?.runTask(task)}
                currentUser={currentUser}
              />
            </div>
          }
          center={
            <div className="h-full min-h-0 overflow-hidden rounded flex flex-col pb-4">
              <ChatWindow
                ref={chatRef}
                selectedCase={selected}
                provider={provider}
                model={model}
                streaming={streaming}
                messages={activeMessages}
                onMessagesChange={setActiveMessages}
                title={selected ? `${selected.alert_id || selected.case_id} • ${selected.merchant}` : 'No alert selected'}
              />
            </div>
          }
          right={
            <div className="h-full min-h-0 overflow-hidden rounded">
              <CaseSnapshot row={selected} />
            </div>
          }
        />
      </div>
    </div>
  );
}
