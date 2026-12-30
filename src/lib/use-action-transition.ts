import { useEffect, useState, useTransition } from "react";

/**
 * useTransition for server actions. React sometimes misses that the updated page has arrived and
 * leaves the button loading forever (about 1 time in 50 on the release page). Any re-render wakes
 * it up, so we cause a small one twice a second while waiting.
 */
export function useActionTransition(): ReturnType<typeof useTransition> {
  const [pending, start] = useTransition();
  const [, nudge] = useState(0);
  useEffect(() => {
    if (!pending) return;
    const timer = setInterval(() => nudge((n) => n + 1), 500);
    return () => clearInterval(timer);
  }, [pending]);
  return [pending, start];
}
