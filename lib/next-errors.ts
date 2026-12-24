import { unstable_rethrow } from "next/navigation";

/**
 * True when `err` is Next's own control-flow error (redirect, notFound).
 * A Server Action that redirects rejects the caller's promise with one of
 * these while the router is already navigating, so client code that awaits
 * an action should treat it as success, not show an error.
 */
export function isNextNavigation(err: unknown): boolean {
  try {
    unstable_rethrow(err);
    return false;
  } catch {
    return true;
  }
}
