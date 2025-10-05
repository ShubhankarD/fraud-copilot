import { useLayoutEffect } from 'react';

/**
 * Observes an element and writes its (offsetHeight + extra) to a CSS variable.
 * Useful for cases like a dynamic chat composer whose height must be reserved
 * as padding in a scrollable area elsewhere.
 */
export function useElementHeightVar(
  ref: React.RefObject<HTMLElement>,
  cssVar: string,
  extra = 0
) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const apply = () => {
      const h = el.offsetHeight || 0;
      document.documentElement.style.setProperty(cssVar, `${h + extra}px`);
    };
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(el);
    window.addEventListener('resize', apply);
    return () => {
      window.removeEventListener('resize', apply);
      ro.disconnect();
    };
  }, [ref, cssVar, extra]);
}