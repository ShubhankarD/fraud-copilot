"use client";

import React, { useEffect, useRef, useState } from "react";
import AdminAssign from "../../components/AdminAssign";
import PageLayout from "../../components/PageLayout";
import HeaderBar from "../../components/HeaderBar";
import SectionCard from "../../components/SectionCard";
import { useRequireAuth } from "../../lib/useRequireAuth";
import { useRouter } from "next/navigation";
import { me as apiMe, logout as apiLogout } from "../../lib/auth";

// API_BASE is used inside the BulkAssignmentContent; keep local there instead of top-level

export default function AdminPage() {
  const ready = useRequireAuth();
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<{ id: number; email: string; roles?: string[] } | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const u = await apiMe();
        setCurrentUser(u ?? null);
      } catch {
        setCurrentUser(null);
      }
    })();
  }, []);

  if (!ready) return null;

  return (
    <PageLayout
      header={
          <HeaderBar
          currentUser={currentUser}
          searchValue={""}
          onSearchChange={() => {}}
          onLogoClick={() => router.push("/admin")}
          onAdminClick={() => router.push("/admin")}
          onToggleDarkMode={() => document.documentElement.classList.toggle("dark")}
          onLogout={async () => {
            try { await apiLogout(); } catch { /* ignore */ }
            window.location.href = "/login";
          }}
        />
      }
    >
      <div className="space-y-6 py-6">
        <div className="flex items-center justify-between">
          <h2 className="text-2xl font-semibold">Admin — Bulk Alert Assignment</h2>
        </div>

        <div className="grid grid-cols-1 gap-6">
          <SectionCard title="Bulk Assignment">
            <BulkAssignmentContent />
          </SectionCard>
        </div>
      </div>
    </PageLayout>
  );
}

function BulkAssignmentContent() {
  const [showUpload, setShowUpload] = React.useState(false);
  const API_BASE = process.env.NEXT_PUBLIC_API_BASE || "http://localhost:8001";

  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <div className="text-sm text-gray-600">Manage alerts and assign to users</div>
        <div>
          <button
            type="button"
            onClick={() => setShowUpload(true)}
            className="inline-flex items-center px-3 py-1.5 text-sm rounded border bg-white text-gray-700 hover:bg-gray-100 dark:bg-gray-700 dark:text-gray-200 dark:border-gray-600 dark:hover:bg-gray-600"
          >
            Upload CSV
          </button>
        </div>
      </div>

      <div>
        <AdminAssign />
      </div>

      {showUpload && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/40" onClick={() => setShowUpload(false)} />
          <div className="relative w-full max-w-2xl mx-4">
            <div className="bg-white dark:bg-gray-800 rounded-lg shadow-lg p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-medium">Upload CSV (admin only)</h3>
                <button
                  aria-label="Close"
                  onClick={() => setShowUpload(false)}
                  className="px-2 py-1 rounded text-gray-600 hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-gray-700"
                >
                  ✕
                </button>
              </div>

              <UploadCsvPanel
                apiBase={API_BASE}
                onUploaded={async () => {
                  try {
                    await fetch(`${API_BASE}/cases?limit=500`, { credentials: "include" });
                  } catch (err) {
                    console.warn("Failed prefetching cases after upload", err);
                  }
                  setShowUpload(false);
                }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function UploadCsvPanel({ apiBase, onUploaded }: { apiBase: string; onUploaded?: (cases: unknown[]) => Promise<void> }) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const doUpload = async (f: File) => {
    try {
      const form = new FormData();
      form.append("file", f);
      const res = await fetch(`${apiBase}/admin/upload-cases`, { method: "POST", body: form, credentials: "include" });
      type ApiUploadResponse = { message?: string; rows?: number; detail?: string } | null;
      const j = (await res.json().catch(() => null)) as ApiUploadResponse;
      if (res.ok) {
        if (j && j.message) setMessage(j.message);
        else setMessage(j && j.rows ? `Uploaded ${j.rows} rows` : "Upload successful");

        try {
          const casesRes = await fetch(`${apiBase}/cases?limit=500`, { credentials: "include" });
          const casesData = await casesRes.json().catch(() => []);
          try { window.dispatchEvent(new CustomEvent("alerts:refreshed", { detail: casesData })); } catch { /* ignore */ }
          if (onUploaded) await onUploaded(casesData as unknown[]);
        } catch {
          // ignore
        }
      } else {
        if (res.status === 401) setMessage("Not authenticated. Please log in and try again.");
        else if (j && typeof j.detail === "string" && j.detail.toLowerCase().includes("missing access token")) setMessage("Not authenticated. Please log in and try again.");
        else setMessage((j && (j.detail || j.message)) || JSON.stringify(j) || "Upload failed");
      }
    } catch {
      setMessage("Upload failed");
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <input
          ref={fileRef}
          id="upload-csv-input"
          type="file"
          accept=".csv"
          onChange={(e) => { const f = e.target.files?.[0]; if (f) doUpload(f); }}
          className="hidden"
        />

        <label htmlFor="upload-csv-input" className="inline-flex items-center px-3 py-1.5 text-sm rounded border bg-white text-gray-700 hover:bg-gray-100 dark:bg-gray-700 dark:text-gray-200 dark:border-gray-600 dark:hover:bg-gray-600 cursor-pointer">
          Choose CSV…
        </label>

        <div className="text-sm text-gray-500">Or drop file to import (CSV)</div>
      </div>

      {message && <div className="mt-1 text-sm text-gray-700 dark:text-gray-200">{message}</div>}

      <div className="text-xs text-gray-500">Note: This operation replaces/imports cases from the CSV.</div>
    </div>
  );
}
