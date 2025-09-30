// lib/demoAuth.ts
// Always clear auth on page load so login is required every time
if (typeof window !== 'undefined') {
  localStorage.removeItem('demo_auth');
}

const KEY = 'demo_auth';

export function isAuthed(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(KEY) === 'true';
  } catch {
    return false;
  }
}

export function setAuthed(v: boolean) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(KEY, v ? 'true' : 'false');
  } catch {}
}

export function logout() {
  setAuthed(false);
}
