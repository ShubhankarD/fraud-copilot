"use client";
import { useEffect, useState } from "react";
import { me, refresh } from "./auth";
import { useRouter } from "next/navigation";

export function useRequireAuth() {
  const router = useRouter();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const u = await me();
      if (!u) {
        try { await refresh(); } catch {}
        const u2 = await me();
        if (!u2) { if (!cancelled) router.replace("/login"); return; }
      }
      if (!cancelled) setReady(true);
    })();
    return () => { cancelled = true; };
  }, [router]);

  return ready;
}
