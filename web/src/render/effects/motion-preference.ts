/** Browser reduced-motion preference shared by renderers and effects. */

const QUERY = '(prefers-reduced-motion: reduce)';

export function prefersReducedMotion(): boolean {
  return window.matchMedia(QUERY).matches;
}

/** Watch for preference changes; returns an unsubscribe function. */
export function watchReducedMotion(
  listener: (reduced: boolean) => void,
): () => void {
  const query = window.matchMedia(QUERY);
  const handler = (): void => listener(query.matches);
  query.addEventListener('change', handler);
  return () => query.removeEventListener('change', handler);
}
