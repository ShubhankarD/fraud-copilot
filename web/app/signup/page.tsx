"use client";
import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { register } from "@/lib/auth";
import { me as apiMe, logout as apiLogout } from "@/lib/auth";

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
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [currentUser, setCurrentUser] = useState<{ id: number; email: string; roles?: string[] } | null>(null);
  const [search, setSearch] = useState("");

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
    <div className="h-screen flex flex-col relative text-gray-900 dark:text-gray-100">
      <div className="absolute inset-0 -z-10">
        <div className="h-[30%] bg-[#09214f]" />
        <div className="h-[70%] bg-[#f6f6f6]" />
      </div>

      <div className="flex-1 overflow-auto">
        <header data-section="header" className="w-full bg-white text-gray-900 dark:bg-gray-900 dark:text-gray-100">
          <div className="relative w-full px-6 py-3">
            <div className="flex items-center justify-between w-full">
              <div className="flex items-center gap-4">
                <button
                  type="button"
                  onClick={() => router.push('/')}
                  title="Home"
                  aria-label="Home"
                  className="w-10 h-10 rounded-lg bg-rose-600 flex items-center justify-center text-white dark:bg-rose-700 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-300 cursor-pointer"
                >
                  <svg className="w-full h-full" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                    <text x="50" y="50" textAnchor="middle" dominantBaseline="middle" fontWeight="700" fontSize="48" fontFamily="Inter, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial" fill="currentColor">FA</text>
                  </svg>
                </button>
                <div className="hidden sm:block">
                  <div className="text-lg font-semibold">Fraud Analyst Copilot</div>
                  <div className="text-xs opacity-80">Analyst Workspace</div>
                </div>
              </div>

              <div className="flex items-center gap-4">
                {currentUser && Array.isArray(currentUser.roles) && currentUser.roles.includes('admin') && (
                  <button onClick={() => { router.push('/admin'); }} className="hidden sm:inline-block px-3 py-1 rounded bg-white text-gray-900 dark:bg-white/10 dark:text-gray-100">Admin</button>
                )}

                <div className="relative">
                  <button
                    aria-label="User menu"
                    aria-haspopup="true"
                    aria-expanded={showUserMenu}
                    onClick={() => setShowUserMenu((s) => !s)}
                    className="w-10 h-10 rounded-full bg-[#09214f] text-white flex items-center justify-center font-medium dark:bg-[#09214f] dark:text-white"
                  >
                    U
                  </button>
                  {showUserMenu && (
                    <div role="menu" aria-label="User menu" className="absolute right-0 mt-2 w-40 bg-white dark:bg-gray-800 rounded-md shadow-lg ring-1 ring-black ring-opacity-5 z-20">
                      <button role="menuitem" onClick={() => { toggleDarkMode(); setShowUserMenu(false); }} className="w-full text-left px-3 py-2 text-sm text-gray-700 dark:text-gray-100 hover:bg-gray-100 dark:hover:bg-gray-700">Dark theme</button>
                      <button role="menuitem" onClick={() => { setShowUserMenu(false); doLogout(); }} className="w-full text-left px-3 py-2 text-sm text-red-600 hover:bg-gray-100 dark:hover:bg-gray-700">Logout</button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="absolute left-1/2 top-1/2 transform -translate-x-1/2 -translate-y-1/2 w-full px-4 pointer-events-none">
              <div className="mx-auto w-full max-w-3xl">
                <div className="relative">
                  <span className="pointer-events-none absolute left-3 inset-y-0 flex items-center text-gray-400 dark:text-gray-400">
                    <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
                      <circle cx="11" cy="11" r="7" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                      <line x1="21" y1="21" x2="16.65" y2="16.65" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </span>
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search Workspace"
                    className={
                      "w-full rounded-full pl-10 pr-4 py-3 bg-white text-gray-900 placeholder-gray-500 shadow-sm border border-gray-300 hover:border-gray-400 " +
                      "focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200 transition-colors duration-150 pointer-events-auto " +
                      "dark:bg-gray-800 dark:text-gray-100 dark:placeholder-gray-400 dark:border-gray-700 focus:dark:border-blue-500"
                    }
                  />
                </div>
              </div>
            </div>
          </div>
        </header>

        <main className="p-10 mt-6 sm:mt-8 md:mt-12">
          <div className="max-w-7xl mx-auto">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 items-start">
              <div className="sm:col-span-2 flex flex-col gap-6">
                <div data-section="kpi-cards" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="p-4 rounded-2xl bg-white shadow-sm transform text-left flex items-center gap-3 dark:bg-gray-800/80 border border-transparent">
                    <div className="w-10 h-10 rounded-lg bg-blue-100 flex items-center justify-center text-blue-700">📥</div>
                    <div>
                      <div className="kpi-label">Alerts Assigned</div>
                      <div className="kpi-number mt-1">0</div>
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl bg-white shadow-sm transform text-left flex items-center gap-3 dark:bg-gray-800/80 border border-transparent">
                    <div className="w-10 h-10 rounded-lg bg-rose-100 flex items-center justify-center text-rose-700">🔥</div>
                    <div>
                      <div className="kpi-label text-rose-700">High Priority</div>
                      <div className="kpi-number mt-1 text-rose-700">0</div>
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl bg-white shadow-sm transform text-left flex items-center gap-3 dark:bg-gray-800/80 border border-transparent">
                    <div className="w-10 h-10 rounded-lg bg-amber-200 flex items-center justify-center text-amber-800">⏳</div>
                    <div>
                      <div className="kpi-label">Pending Actions</div>
                      <div className="kpi-number mt-1 text-amber-800">0</div>
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl bg-white shadow-sm transform text-left flex items-center gap-3 dark:bg-gray-800/80 border border-transparent">
                    <div className="w-10 h-10 rounded-lg bg-emerald-100 flex items-center justify-center text-emerald-800">✅</div>
                    <div>
                      <div className="kpi-label">Closed This Week</div>
                      <div className="kpi-number mt-1 text-emerald-800">0</div>
                    </div>
                  </div>
                </div>

                <div data-section="alerts-card" className="rounded-2xl bg-[#e2e7f5] dark:bg-gray-900/70 p-6 shadow-sm border border-[#d5dbe9] dark:border-gray-800 w-full max-w-4xl mx-auto space-y-4">
                  <div data-section="filters" className="flex flex-col sm:flex-row items-start sm:items-center gap-3 mb-2">
                    <h2 className="text-lg font-semibold">Create your account</h2>
                  </div>

                  <div className="mt-4">
                    <div className="p-6 bg-white rounded-lg border dark:bg-gray-800 dark:text-gray-200 dark:border-gray-800">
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
                  </div>
                </div>
              </div>

              <div className="sm:col-span-1 flex flex-col gap-4">
                <div data-section="ai-insights" className="p-4 rounded-2xl bg-white shadow-sm transform hover:-translate-y-0.5 transition-all dark:bg-gray-800/80 cursor-pointer border border-transparent hover:border-slate-200 dark:border-gray-700 dark:border-opacity-40 dark:hover:border-gray-600 sticky top-6">
                  <h3 className="font-semibold mb-2">AI Insights</h3>
                  <ul className="space-y-2 text-sm text-gray-700 dark:text-gray-300">
                    <li>3 cases flagged with unusual transaction patterns</li>
                    <li>2 accounts show suspicious activity</li>
                    <li>Copilot suggests reviewing high-value refunds first</li>
                  </ul>
                </div>
                <div data-section="notifications" className="p-4 rounded-2xl bg-white shadow-sm transform hover:-translate-y-0.5 transition-all dark:bg-gray-800/80 cursor-pointer border border-transparent hover:border-slate-200 dark:border-gray-700 dark:border-opacity-40 dark:hover:border-gray-600 sticky top-40">
                  <h3 className="font-semibold mb-2">Notifications</h3>
                  <div className="text-sm text-gray-600 dark:text-gray-300">No new system alerts</div>
                </div>
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}