"use client";
import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { register, me as apiMe, logout as apiLogout } from "@/lib/auth";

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
  const [currentUser, setCurrentUser] = useState<{ id: number; email: string; roles?: string[] } | null>(null);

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

  const toggleDarkMode = () => document.documentElement.classList.toggle('dark');
  const doLogout = async () => { await apiLogout(); window.location.href = '/login'; };

  useEffect(() => {
    let mounted = true;
    (async () => {
      try { const u = await apiMe(); if (mounted) setCurrentUser(u); } catch (e) { if (mounted) setCurrentUser(null); }
    })();
    return () => { mounted = false; };
  }, []);

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-600 via-blue-400 to-indigo-200 text-gray-900 p-6 relative">
      <div className="w-full max-w-4xl rounded-3xl shadow-2xl overflow-hidden bg-white flex flex-col md:flex-row">
        {/* Left: form (similar styling to login) */}
        <div className="md:w-1/2 w-full p-10 bg-white">
          <h1 className="text-3xl font-extrabold mb-6 text-center">Create Account</h1>
          <form onSubmit={onSubmit} className="space-y-5">
                        <div>
            <label className="block text-sm mb-2 font-medium text-gray-600" htmlFor="name">Full name (optional)</label>
            <div className="relative">
              <input
                id="name"
                className="w-full border border-gray-200 rounded-lg px-4 py-3 bg-gray-50 text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-300"
                placeholder="Ada Lovelace"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
                        </div>

                        <div>
            <label className="block text-sm mb-2 font-medium text-gray-600" htmlFor="email">Email</label>
            <div className="relative">
              <input
                id="email"
                type="email"
                className="w-full border border-gray-200 rounded-lg px-4 py-3 bg-gray-50 text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-300"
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
              <input
                id="password"
                type={showPw ? "text" : "password"}
                className="w-full border border-gray-200 rounded-lg px-4 py-3 pr-10 bg-gray-50 text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-300"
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
                {showPw ? 'Hide' : 'Show'}
              </button>
            </div>
                        </div>

                        <div>
            <label className="block text-sm mb-2 font-medium text-gray-600" htmlFor="confirm">Confirm password</label>
            <div className="relative">
              <input
                id="confirm"
                type={showConfirm ? "text" : "password"}
                className="w-full border border-gray-200 rounded-lg px-4 py-3 pr-10 bg-gray-50 text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-300"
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
                {showConfirm ? 'Hide' : 'Show'}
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
        {/* Right: simplified illustration pane (optional minimal) */}
        <div className="md:w-1/2 w-full p-10 bg-gradient-to-b from-blue-50 to-white flex flex-col items-center justify-center">
          <div className="w-40 h-40 mb-4 opacity-90">
            <svg viewBox="0 0 160 160" className="w-full h-full">
              <circle cx="80" cy="80" r="72" fill="#eef2ff" />
              <rect x="40" y="55" width="80" height="50" rx="8" fill="#ffffff" stroke="#dbeafe" />
              <rect x="50" y="65" width="18" height="30" rx="4" fill="#93c5fd" />
              <rect x="72" y="60" width="18" height="35" rx="4" fill="#3b82f6" />
              <rect x="94" y="70" width="18" height="25" rx="4" fill="#1d4ed8" />
              <path d="M50 95 Q80 40 110 85" fill="none" stroke="#6366f1" strokeWidth="4" strokeLinecap="round" />
            </svg>
          </div>
          <h2 className="text-xl font-bold text-gray-800 mb-2">Welcome</h2>
          <p className="text-sm text-gray-600 max-w-xs text-center">Create an account to start exploring the Fraud Analyst Copilot workspace.</p>
        </div>
      </div>
    </div>
  );
}