"use client";

import React, { useRef, useState } from "react";
import AdminAssign from "../../components/AdminAssign";
import { useRequireAuth } from "../../lib/useRequireAuth";
import { useRouter } from "next/navigation";
import { logout as apiLogout } from "../../lib/auth";
// ...existing code...

const API_BASE = process.env.NEXT_PUBLIC_API_BASE || 'http://localhost:8001';

export default function AdminPage() {
  const ready = useRequireAuth();
  const router = useRouter();
  if (!ready) return null;

  const handleLogout = async () => {
    try {
      await apiLogout();
    } catch (e) {
      console.warn("Logout request failed", e);
    }
    router.replace("/login");
  };

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-4">
  <h2 className="text-2xl font-semibold">Admin — Bulk Alert Assignment</h2>
        <div>
          <button
            onClick={handleLogout}
            className="px-3 py-1.5 text-sm rounded border bg-white text-gray-700 hover:bg-gray-100 dark:bg-gray-700 dark:text-gray-200 dark:border-gray-600 dark:hover:bg-gray-600"
          >
            Logout
          </button>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-6">
        <div>
          <AdminAssign />
        </div>
        <div className="p-4 border rounded bg-white dark:bg-gray-800">
          <h3 className="font-semibold mb-2">Upload CSV (admin only)</h3>
          <UploadCsvPanel apiBase={API_BASE} onUploaded={async (casesData: any[]) => {
            // If AdminAssign is mounted it will fetch new cases itself; but in
            // case we want to provide explicit data we could integrate via a
            // shared state. For now just call the API to ensure server-side
            // consistency and let AdminAssign re-fetch (keeps component
            // boundaries simple).
            try {
              await fetch(`${API_BASE}/cases?limit=500`, { credentials: 'include' });
            } catch (e) {
              console.warn('Failed prefetching cases after upload', e);
            }
          }} />
        </div>
      </div>
    </div>
  );
}

function UploadCsvPanel({ apiBase, onUploaded }: { apiBase: string; onUploaded?: (cases: any[]) => Promise<void> }) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const doUpload = async (f: File) => {
    try {
      const form = new FormData();
      form.append('file', f);
      const res = await fetch(`${apiBase}/admin/upload-cases`, { method: 'POST', body: form, credentials: 'include' });
      const j = await res.json();
      if (res.ok) {
        // Prefer a server-provided human message when available (e.g.
        // "No new alerts were uploaded...") — otherwise fall back to
        // showing the number of rows.
        if (j && j.message) {
          setMessage(j.message);
        } else {
          setMessage(`Uploaded ${j.rows} rows`);
        }
        // After a successful upload, fetch refreshed cases and call callback if present
        try {
          const casesRes = await fetch(`${apiBase}/cases?limit=500`, { credentials: 'include' });
          const casesData = await casesRes.json().catch(() => []);
          try { window.dispatchEvent(new CustomEvent('alerts:refreshed', { detail: casesData })); } catch (e) { /* ignore */ }
          if (onUploaded) await onUploaded(casesData);
        } catch (e) {
          // ignore fetch errors here; AdminAssign will re-fetch when mounted
        }
      } else {
        // Map common auth error to a friendlier message so users know to
        // re-authenticate instead of seeing a raw token error.
        if (res.status === 401) {
          setMessage('Not authenticated. Please log in and try again.');
        } else if (j && typeof j.detail === 'string' && j.detail.toLowerCase().includes('missing access token')) {
          setMessage('Not authenticated. Please log in and try again.');
        } else {
          // Show readable error detail returned by the API where possible.
          setMessage((j && (j.detail || j.message)) || JSON.stringify(j) || 'Upload failed');
        }
      }
    } catch (e) {
      setMessage('Upload failed');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <div>
      <input ref={fileRef} type="file" accept=".csv" onChange={e => { const f = e.target.files?.[0]; if (f) doUpload(f); }} />
      {message && <div className="mt-2 text-sm">{message}</div>}
      <div className="mt-3 text-xs text-gray-500">Note: This operation replaces/imports cases from the CSV.</div>
    </div>
  );
}
