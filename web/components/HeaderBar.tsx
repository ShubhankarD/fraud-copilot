"use client";
import React from "react";
import { usePathname, useRouter } from 'next/navigation';

type User = { id: number; email: string; roles?: string[] } | null;

export interface HeaderBarProps {
  currentUser: User;
  /** Current value for the centered search input */
  searchValue: string;
  /** Called when search input changes */
  onSearchChange: (v: string) => void;
  /** Click handler for logo/home button */
  onLogoClick?: () => void;
  /** Click handler for Admin button (shown only if user has admin role) */
  onAdminClick?: () => void;
  /** Toggle dark mode */
  onToggleDarkMode: () => void;
  /** Logout handler */
  onLogout: () => Promise<void> | void;
  /** Extra class names */
  className?: string;
  /** Whether to display the centered search bar (default true) */
  showSearch?: boolean;
}

/**
 * HeaderBar (renamed from DashboardHeader) extracted from dashboard for reuse.
 */
export default function HeaderBar({
  currentUser,
  searchValue,
  onSearchChange,
  onLogoClick,
  onAdminClick,
  onToggleDarkMode,
  onLogout,
  className = "",
  showSearch = true,
}: HeaderBarProps) {
  const [showUserMenu, setShowUserMenu] = React.useState(false);
  const isAdmin = !!(currentUser && Array.isArray(currentUser.roles) && currentUser.roles.includes("admin"));
  const router = useRouter();
  const pathname = usePathname();
  // Friendly display name: prefer `name` if provided by API, otherwise derive from email
  const displayName = React.useMemo(() => {
    if (!currentUser) return "User";
    // prefer a name property if present (avoid `any` by using a generic lookup)
    const maybeName = (currentUser as Record<string, unknown>)['name'];
    if (typeof maybeName === 'string' && maybeName.trim()) return maybeName.trim();
    const email = currentUser.email || "";
    const local = email.split("@")[0] || email;
    const parts = local.split(/[.\-_ ]+/).filter(Boolean);
    const titled = parts.map(p => p.length === 0 ? p : p[0].toUpperCase() + p.slice(1)).join(" ");
    return titled || email || "User";
  }, [currentUser]);

  return (
    <header data-section="header" className={`w-full bg-white text-gray-900 dark:bg-gray-900 dark:text-gray-100 ${className}`}>
      <div className="relative w-full px-6 py-3">
        <div className="flex items-center justify-between w-full">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={onLogoClick ?? (() => {
                try {
                  if (typeof pathname === 'string' && pathname.startsWith('/admin')) router.push('/admin');
                  else router.push('/');
                } catch (e) {
                  // fallback
                  router.push('/');
                }
              })}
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
            {isAdmin && (
              <button onClick={onAdminClick} className="hidden sm:inline-block px-3 py-1 rounded bg-white text-gray-900 dark:bg-white/10 dark:text-gray-100">
                Admin
              </button>
            )}
            {/* Dashboard navigation removed as per latest requirement */}

            <div className="relative flex items-center gap-2">
              {/** derive initials from displayName (first + last initial) */}
              {(() => {
                const display = (displayName || "User").trim();
                const words = display.split(/\s+/).filter(Boolean);
                let initials = "U";
                  if (words.length >= 2) {
                    const first = (words[0]?.[0]) ?? "";
                    const last = (words[words.length - 1]?.[0]) ?? "";
                    initials = `${first}${last}`;
                  } else if (words.length === 1) {
                    const w = words[0] ?? '';
                    initials = (w[0] ?? '') + (w[1] ?? '');
                  }
                const disp = initials.toUpperCase();

                return (
                  <>
                    <button
                      aria-label={`User menu: ${display || 'User'}`}
                      aria-haspopup="true"
                      aria-expanded={showUserMenu}
                      onClick={() => setShowUserMenu((s) => !s)}
                      className="w-10 h-10 rounded-full bg-[#09214f] text-white flex items-center justify-center font-medium dark:bg-[#09214f] dark:text-white"
                    >
                      {disp}
                    </button>
                    <div className="hidden sm:block text-sm text-gray-700 dark:text-gray-200 truncate max-w-[12rem]">{display}</div>
                  </>
                );
              })()}

              {showUserMenu && (
                  <div
                    role="menu"
                    aria-label="User menu"
                    className="absolute right-0 top-full mt-2 w-48 bg-white dark:bg-gray-800 rounded-md shadow-lg ring-1 ring-black ring-opacity-5 z-50 overflow-hidden"
                  >
                  <div className="px-3 py-2 text-sm text-gray-700 dark:text-gray-100">{displayName}</div>
                  <div className="border-t" />
                  <button
                    role="menuitem"
                    onClick={() => { onToggleDarkMode(); setShowUserMenu(false); }}
                    className="w-full text-left px-3 py-2 text-sm text-gray-700 dark:text-gray-100 hover:bg-gray-100 dark:hover:bg-gray-700"
                  >
                    Dark theme
                  </button>
                  <button
                    role="menuitem"
                    onClick={async () => { setShowUserMenu(false); await onLogout(); }}
                    className="w-full text-left px-3 py-2 text-sm text-red-600 hover:bg-gray-100 dark:hover:bg-gray-700"
                  >
                    Logout
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {showSearch && (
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
                  value={searchValue}
                  onChange={(e) => onSearchChange(e.target.value)}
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
        )}
      </div>
    </header>
  );
}
