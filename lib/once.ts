const inflight = new Map<string, Promise<unknown>>();

/**
 * Runs `fn(key)` at most once per (scope, key) while it is pending or after
 * it succeeds; a second call gets the same promise. For single-use actions
 * such as an email confirmation code, which React may trigger twice (effects
 * run twice in development). A failed call is forgotten so it can be retried.
 */
export function onceForKey<T>(scope: string, key: string, fn: (key: string) => Promise<T>): Promise<T> {
  const id = `${scope}:${key}`;
  const existing = inflight.get(id);
  if (existing) return existing as Promise<T>;
  const p = fn(key).catch((err) => {
    inflight.delete(id);
    throw err;
  });
  inflight.set(id, p);
  return p;
}
