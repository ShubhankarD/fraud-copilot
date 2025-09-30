"use client";
import React, { FormEvent, useEffect, useRef, useState } from "react";
import { login, requestReset, me as apiMe } from "@/lib/auth";
import { useRouter } from "next/navigation";

export default function LoginPage() {
  const [email, setEmail] = useState("Subhankara.Dash@pwc.com"); // mirror old default
  const [pw, setPw] = useState("StrongPass123!"); // mirror old default
  const [err, setErr] = useState<string | null>(null);
  const [showPass, setShowPass] = useState(false);
  const [showForgot, setShowForgot] = useState(false);
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotSent, setForgotSent] = useState(false);
  const [remember, setRemember] = useState(false);
  const [activeIndicator, setActiveIndicator] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const resumeTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (resumeTimeoutRef.current) {
        clearTimeout(resumeTimeoutRef.current);
        resumeTimeoutRef.current = null;
      }
    };
  }, []);
  const slides = [
    {
      title: "Fraud Analyst Copilot",
      desc: "See a quick snapshot of ongoing tasks and performance metrics to keep things on track.",
    },
    {
      title: "Collaborate with your team",
      desc: "Share updates and assign tasks directly from your dashboard to move work forward.",
    },
    {
      title: "Spot trends & risks",
      desc: "Identify anomalies early with consolidated metrics and alerts so you can act fast.",
    },
  ];
  const forgotRef = useRef<HTMLDivElement | null>(null);
  const forgotInputRef = useRef<HTMLInputElement | null>(null);
  const router = useRouter();

  useEffect(() => {
    // load remembered email if present
    try {
      const saved = localStorage.getItem("rememberedEmail");
      if (saved) {
        setEmail(saved);
        setRemember(true);
      }
    } catch (e) {}

    function onKey(e: KeyboardEvent) {
      if (!showForgot) return;
      if (e.key === "Escape") setShowForgot(false);
      if (e.key === "Tab" && forgotRef.current) {
        const focusables = forgotRef.current.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          last.focus();
          e.preventDefault();
        } else if (!e.shiftKey && document.activeElement === last) {
          first.focus();
          e.preventDefault();
        }
      }
    }
    if (showForgot) {
      setTimeout(() => forgotInputRef.current?.focus(), 0);
      document.addEventListener("keydown", onKey);
    }
    return () => document.removeEventListener("keydown", onKey);
  }, [showForgot]);

  useEffect(() => {
    if (isPaused) return undefined;
    const id = setInterval(() => {
      setActiveIndicator((i) => (i + 1) % 3);
    }, 2000); // advance every 2s
    return () => clearInterval(id);
  }, [isPaused]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setErr(null);
    try {
      await login(email, pw);
      try {
        if (remember) localStorage.setItem("rememberedEmail", email);
        else localStorage.removeItem("rememberedEmail");
      } catch (e) {}
      // After login, check current user roles and redirect admins to /admin
      try {
        const u = await apiMe();
        if (u && Array.isArray(u.roles) && u.roles.includes("admin")) {
          router.replace("/admin");
          return;
        }
      } catch (e) {
        // ignore and fall back to dashboard
      }
      router.replace("/dashboard");
    } catch {
      setErr("Invalid email or password");
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-600 via-blue-400 to-indigo-200 text-gray-900 p-6 relative">
      <div className="w-full max-w-4xl rounded-3xl shadow-2xl overflow-hidden bg-white flex flex-col md:flex-row">
        {/* Left: form */}
        <div className="md:w-1/2 w-full p-10 bg-white">
          <h1 className="text-3xl font-extrabold mb-6 text-center">Login</h1>

          <form onSubmit={onSubmit} className="space-y-5">
            <div>
              <label className="block text-sm mb-2 font-medium text-gray-600">Email</label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M16 21v-2a4 4 0 00-8 0v2M12 11a4 4 0 100-8 4 4 0 000 8z" />
                  </svg>
                </span>
                <input
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full border border-gray-200 rounded-lg px-10 py-3 bg-gray-50 text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-300"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm mb-2 font-medium text-gray-600">Password</label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m6-6V9a6 6 0 10-12 0v2m12 0H6m12 0a2 2 0 012 2v6a2 2 0 01-2 2H6a2 2 0 01-2-2v-6a2 2 0 012-2" />
                  </svg>
                </span>
                <input
                  type={showPass ? "text" : "password"}
                  value={pw}
                  onChange={(e) => setPw(e.target.value)}
                  placeholder="Password"
                  className="w-full border border-gray-200 rounded-lg px-10 py-3 pr-10 bg-gray-50 text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-300"
                />
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => setShowPass((v) => !v)}
                  className="absolute right-3 top-3 text-gray-400 hover:text-gray-600"
                  aria-label={showPass ? "Hide password" : "Show password"}
                >
                  {showPass ? (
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
              <div className="mt-2">
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-2 text-sm select-none">
                    <input
                      type="checkbox"
                      className="accent-blue-600 w-3 h-3"
                      checked={remember}
                      onChange={(e) => setRemember(e.target.checked)}
                    />
                    Remember me
                  </label>

                  <button type="button" onClick={() => setShowForgot(true)} className="text-sm text-blue-600 hover:underline">
                    Forgot password?
                  </button>
                </div>
              </div>
            </div>

            {err && <div className="text-sm text-red-600">{err}</div>}

            <div>
              <button
                type="submit"
                className="w-full rounded-full px-4 py-3 font-semibold text-white bg-blue-600 hover:bg-blue-700 transition"
              >
                Log in
              </button>
            </div>

            <p className="text-center text-sm text-gray-500">
              Don't have an account? <a href="/signup" className="text-blue-600 underline">Sign up</a>
            </p>
          </form>
        </div>

        {/* Right: illustration + copy */}
        <div
          className="md:w-1/2 w-full p-10 bg-gradient-to-b from-blue-50 to-white flex flex-col items-center justify-center"
          onMouseEnter={() => setIsPaused(true)}
          onMouseLeave={() => setIsPaused(false)}
          onFocus={() => setIsPaused(true)}
          onBlur={() => setIsPaused(false)}
          tabIndex={0}
        >
          <div className="w-48 h-48 mb-4">
            {/* richer decorative SVG: card with bars, line, pie and subtle accents */}
            <svg viewBox="0 0 160 160" className="w-full h-full">
              <defs>
                <linearGradient id="gradA" x1="0" x2="1">
                  <stop offset="0%" stopColor="#a5f3fc" />
                  <stop offset="100%" stopColor="#60a5fa" />
                </linearGradient>
                <linearGradient id="gradB" x1="0" x2="1">
                  <stop offset="0%" stopColor="#c7b3ff" />
                  <stop offset="100%" stopColor="#6366f1" />
                </linearGradient>
              </defs>

              {/* background soft blob */}
              <path d="M20 40c10-30 70-40 110-20s30 70 10 100-80 40-110 20S10 80 20 40z" fill="#eef2ff" opacity="0.9" />

              {/* main card */}
              <rect x="18" y="30" width="124" height="84" rx="12" fill="#ffffff" stroke="#e6eefc" />

              {/* bars */}
              <rect x="34" y="78" width="12" height="28" rx="3" fill="url(#gradA)" />
              <rect x="56" y="66" width="12" height="40" rx="3" fill="#60a5fa" />
              <rect x="78" y="54" width="12" height="52" rx="3" fill="#2563eb" />
              <rect x="100" y="44" width="12" height="62" rx="3" fill="#1e3a8a" />

              {/* line sparkline */}
              <polyline points="30,60 46,50 62,56 78,44 94,48 110,40" fill="none" stroke="url(#gradB)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />

              {/* pie chart */}
              <g transform="translate(120,48)">
                <circle cx="0" cy="0" r="16" fill="#eef6ff" />
                <path d="M0 -16 A16 16 0 0 1 11 6 L0 0 Z" fill="#60a5fa" />
                <path d="M11 6 A16 16 0 0 1 -12 4 L0 0 Z" fill="#4f46e5" />
                <path d="M-12 4 A16 16 0 0 1 0 -16 L0 0 Z" fill="#7dd3fc" />
              </g>

              {/* accent dot */}
              <circle cx="136" cy="22" r="6" fill="#ffb4a2" />

              {/* subtle decorative rounded squares */}
              <rect x="24" y="36" width="18" height="8" rx="3" fill="#f8fafc" />
              <rect x="48" y="36" width="28" height="8" rx="3" fill="#f8fafc" />
            </svg>
          </div>

          <div className="relative w-full max-w-xs min-h-[72px]">
            {slides.map((s, i) => (
              <div
                key={i}
                className={
                  "absolute inset-0 flex flex-col items-center justify-center text-center transition-opacity duration-500 " +
                  (i === activeIndicator ? "opacity-100" : "opacity-0 pointer-events-none")
                }
                aria-hidden={i === activeIndicator ? "false" : "true"}
              >
                <h2 className="text-xl font-bold text-gray-800 mb-2">{s.title}</h2>
                <p className="text-sm text-gray-600 max-w-xs">{s.desc}</p>
              </div>
            ))}
          </div>

          <div className="mt-6 flex items-center gap-2">
            {[0, 1, 2].map((i) => (
              <button
                key={i}
                type="button"
                aria-label={`Show slide ${i + 1}`}
                aria-pressed={i === activeIndicator}
                onClick={() => {
                  if (resumeTimeoutRef.current) {
                    clearTimeout(resumeTimeoutRef.current);
                  }
                  setActiveIndicator(i);
                  // pause auto-advance temporarily so user's choice sticks
                  setIsPaused(true);
                  resumeTimeoutRef.current = setTimeout(() => {
                    setIsPaused(false);
                    resumeTimeoutRef.current = null;
                  }, 5000); // resume after 5s
                }}
                className={
                  "w-10 h-2 rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-blue-300 " +
                  (i === activeIndicator ? "bg-blue-600" : "bg-blue-200")
                }
              />
            ))}
          </div>
        </div>
      </div>

      {showForgot && (
        <div className="fixed inset-0 flex items-center justify-center bg-black/50 z-50">
          <div
            ref={forgotRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="forgot-title"
            className="relative bg-white p-6 rounded-xl shadow-lg w-80"
          >
            <button
              onClick={() => setShowForgot(false)}
              className="absolute top-3 right-3 text-gray-500 hover:text-gray-700"
              aria-label="Close"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>

            <h2 id="forgot-title" className="text-lg font-bold mb-2">Reset Password</h2>
            {!forgotSent ? (
              <>
                <p className="text-sm mb-4">Enter your email to receive a reset link.</p>
                <input
                  ref={forgotInputRef}
                  type="email"
                  placeholder="you@example.com"
                  value={forgotEmail}
                  onChange={(e) => setForgotEmail(e.target.value)}
                  className="w-full border rounded-lg px-3 py-2 mb-4 bg-white text-gray-900"
                />
                <div className="flex justify-end gap-2">
                  <button
                    className="rounded-full px-4 py-2 font-bold text-white bg-blue-600 hover:bg-blue-700 transition text-sm"
                    onClick={async () => {
                      await requestReset(forgotEmail);
                      setForgotSent(true);
                    }}
                  >
                    Send link
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="text-sm mb-4">If that email exists, a reset link has been sent.</p>
                <div className="flex justify-end">
                  <button
                    className="rounded-full px-4 py-2 font-bold text-white bg-blue-600 hover:bg-blue-700 transition text-sm"
                    onClick={() => {
                      setShowForgot(false);
                      setForgotSent(false);
                      setForgotEmail("");
                    }}
                  >
                    Done
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
