// web/lib/auth.ts
import { api } from "./api";

/** Auth core */
export async function register(email: string, password: string) {
  return api("/auth/register", { method: "POST", body: JSON.stringify({ email, password }) });
}
export async function login(email: string, password: string) {
  return api("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
}
export async function logout() {
  return api("/auth/logout", { method: "POST" });
}
export async function refresh() {
  return api("/auth/refresh", { method: "POST" });
}
export async function me(): Promise<{ id: number; email: string; roles?: string[] } | null> {
  try { return await api("/auth/me"); } catch { return null; }
}

/** Sessions (multi-device) */
export async function listSessions() {
  return api("/auth/sessions");
}

/** Password reset */
export async function requestReset(email: string) {
  return api("/auth/request-reset", { method: "POST", body: JSON.stringify({ email }) });
}
export async function resetPassword(token: string, newPassword: string) {
  return api("/auth/reset", { method: "POST", body: JSON.stringify({ token, new_password: newPassword }) });
}
