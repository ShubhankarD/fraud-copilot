// /hooks/usePagination.ts
import { useEffect, useMemo, useState } from "react";
export function usePagination<T>(items: T[], pageSize = 10) {
  const [page, setPage] = useState(1);
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);
  const slice = useMemo(
    () => items.slice((page - 1) * pageSize, page * pageSize),
    [items, page, pageSize]
  );

  return {
    page,
    setPage,
    totalPages,
    pageItems: slice,
    startIndex: items.length ? (page - 1) * pageSize + 1 : 0,
    endIndex: Math.min(items.length, page * pageSize),
  };
}
