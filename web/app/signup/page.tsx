"use client";
import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { register } from "@/lib/auth";

export default function SignUpPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [agree, setAgree] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);

    if (!email) return setErr("Email is required.");
    if (pw.length < 8) return setErr("Password must be at least 8 characters.");
    if (pw !== confirm) return setErr("Passwords do not match.");
    if (!agree) return setErr("You must agree to the Terms.");

    try {
      setLoading(true);
      await register(email, pw);
      router.replace("/login");
    } catch (e) {
      setErr("Sign up failed. This email may already be in use.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-600 via-blue-400 to-indigo-200 text-gray-900 p-6">
      <div className="w-full max-w-4xl rounded-3xl shadow-2xl overflow-hidden bg-white flex flex-col md:flex-row">
        <div className="md:w-1/2 w-full p-10 bg-white">
          <h1 className="text-3xl font-extrabold mb-4">Create your account</h1>
          <p className="text-sm text-gray-600 mb-6">Join to get access to task snapshots, alerts, and insights.</p>

          <form onSubmit={onSubmit} className="space-y-5">
            <div>
              <label className="block text-sm mb-2 font-medium text-gray-600" htmlFor="name">Full name (optional)</label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M16 21v-2a4 4 0 00-8 0v2M12 11a4 4 0 100-8 4 4 0 000 8z" />
                  </svg>
                </span>
                <input
                  id="name"
                  className="w-full border border-gray-200 rounded-lg px-10 py-3 bg-gray-50 text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-300"
                  placeholder="Ada Lovelace"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
            </div>

            <div>
              <label className="block text-sm mb-2 font-medium text-gray-600" htmlFor="email">Email</label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M16 12H8m8 4H8m8-8H8m12 8V8a2 2 0 00-2-2H6a2 2 0 00-2 2v10a2 2 0 002 2h12a2 2 0 002-2z" />
                  </svg>
                </span>
                <input
                  id="email"
                  type="email"
                  className="w-full border border-gray-200 rounded-lg px-10 py-3 bg-gray-50 text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-300"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-sm mb-2 font-medium text-gray-600" htmlFor="password">Password</label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m6-6V9a6 6 0 10-12 0v2m12 0H6m12 0a2 2 0 012 2v6a2 2 0 01-2 2H6a2 2 0 01-2-2v-6a2 2 0 012-2" />
                  </svg>
                </span>
                <input
                  id="password"
                  type={showPw ? "text" : "password"}
                  className="w-full border border-gray-200 rounded-lg px-10 py-3 pr-10 bg-gray-50 text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-300"
                  placeholder="••••••••"
                  value={pw}
                  onChange={(e) => setPw(e.target.value)}
                  required
                  minLength={8}
                />
                <button
                  type="button"
                  onClick={() => setShowPw((v) => !v)}
                  className="absolute right-3 top-3 text-gray-400 hover:text-gray-600"
                  aria-label={showPw ? "Hide password" : "Show password"}
                >
                  {showPw ? (
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M13.875 18.825A10.05 10.05 0 0112 19c-5 0-9.27-3.11-10.5-7.5A10.05 10.05 0 0112 5c2.03 0 3.93.6 5.5 1.625M19.07 4.93l-14.14 14.14" />
                      <path strokeLinecap="round" strokeLinejoin="round" d="M9.88 9.88a3 3 0 104.24 4.24" />
                    </svg>
                  ) : (
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                      <path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                    </svg>
                  )}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-sm mb-2 font-medium text-gray-600" htmlFor="confirm">Confirm password</label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m6-6V9a6 6 0 10-12 0v2m12 0H6m12 0a2 2 0 012 2v6a2 2 0 01-2 2H6a2 2 0 01-2-2v-6a2 2 0 012-2" />
                  </svg>
                </span>
                <input
                  id="confirm"
                  type={showConfirm ? "text" : "password"}
                  className="w-full border border-gray-200 rounded-lg px-10 py-3 pr-10 bg-gray-50 text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-300"
                  placeholder="••••••••"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  required
                  minLength={8}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirm((v) => !v)}
                  className="absolute right-3 top-3 text-gray-400 hover:text-gray-600"
                  aria-label={showConfirm ? "Hide password" : "Show password"}
                >
                  {showConfirm ? (
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M13.875 18.825A10.05 10.05 0 0112 19c-5 0-9.27-3.11-10.5-7.5A10.05 10.05 0 0112 5c2.03 0 3.93.6 5.5 1.625M19.07 4.93l-14.14 14.14" />
                      <path strokeLinecap="round" strokeLinejoin="round" d="M9.88 9.88a3 3 0 104.24 4.24" />
                    </svg>
                  ) : (
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                      <path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                    </svg>
                  )}
                </button>
              </div>
            </div>

            <label className="flex items-center gap-2 text-sm select-none">
              <input type="checkbox" className="accent-blue-600 w-4 h-4" checked={agree} onChange={e=>setAgree(e.target.checked)} />
              I agree to the <a className="underline text-blue-700" href="/terms" target="_blank" rel="noreferrer">Terms</a> and <a className="underline text-blue-700" href="/privacy" target="_blank" rel="noreferrer">Privacy Policy</a>
            </label>

            {err && <p className="text-sm text-red-600">{err}</p>}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-full px-4 py-3 font-semibold text-white bg-blue-600 hover:bg-blue-700 transition disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {loading ? "Creating..." : "Create account"}
            </button>

            <p className="text-center text-sm text-gray-500">Already have an account? <a href="/login" className="text-blue-600 underline">Sign in</a></p>
          </form>
        </div>

        <div className="md:w-1/2 w-full p-10 bg-gradient-to-b from-blue-50 to-white flex flex-col items-center justify-center">
          <div className="w-40 h-40 mb-4">
            <svg viewBox="0 0 120 120" className="w-full h-full">
              <defs>
                <linearGradient id="g2" x1="0" x2="1">
                  <stop offset="0%" stopColor="#7dd3fc" />
                  <stop offset="100%" stopColor="#4f46e5" />
                </linearGradient>
              </defs>
              <rect x="6" y="14" width="108" height="92" rx="12" fill="#eef2ff" />
              <circle cx="40" cy="60" r="7" fill="#60a5fa" />
              <circle cx="60" cy="48" r="7" fill="#2563eb" />
              <circle cx="80" cy="36" r="7" fill="#1e40af" />
            </svg>
          </div>

          <h2 className="text-xl font-bold text-gray-800 mb-2 text-center">Welcome to your workspace</h2>
          <p className="text-sm text-gray-600 text-center max-w-xs">Create an account to start tracking projects, generating insights, and collaborating with your team.</p>

          <div className="mt-6 flex items-center gap-2">
            <span className="w-10 h-2 rounded-full bg-blue-600" />
            <span className="w-10 h-2 rounded-full bg-blue-200" />
            <span className="w-10 h-2 rounded-full bg-blue-200" />
          </div>
        </div>
      </div>
    </div>
  );
}