// /hooks/useSingleSort.ts
import { useCallback, useEffect, useState } from "react";
type Dir = "asc" | "desc";
export function useSingleSort<K extends string>(validKeys: readonly K[]) {
  const [sort, setSort] = useState<{ key: K; dir: Dir } | null>(null);

  const serialize = useCallback(
    (s: typeof sort) => (s ? `${s.key}:${s.dir}` : ""),
    []
  );
  const parse = useCallback(
    (raw?: string): typeof sort => {
      if (!raw) return null;
      const [k, d] = raw.split(":");
      const key = k as K;
      const dir: Dir = d === "desc" ? "desc" : "asc";
      return validKeys.includes(key) ? { key, dir } : null;
    },
    [validKeys]
  );

  // hydrate
  useEffect(() => {
    try {
      const url = new URL(window.location.href);
      const fromUrl = parse(url.searchParams.get("sort") || undefined);
      if (fromUrl) return void setSort(fromUrl);
      const fromStorage = parse(
        localStorage.getItem("dashboardSort") || undefined
      );
      if (fromStorage) setSort(fromStorage);
    } catch {}
  }, [parse]);

  // persist
  useEffect(() => {
    try {
      const raw = serialize(sort);
      const url = new URL(window.location.href);
      if (raw) url.searchParams.set("sort", raw);
      else url.searchParams.delete("sort");
      window.history.replaceState({}, "", url.toString());
      localStorage.setItem("dashboardSort", raw);
    } catch {}
  }, [sort, serialize]);

  const toggle = (key: K) =>
    setSort((prev) =>
      prev && prev.key === key
        ? { key, dir: prev.dir === "asc" ? "desc" : "asc" }
        : { key, dir: "asc" }
    );

  return { sort, toggle };
}
