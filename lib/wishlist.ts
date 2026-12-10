"use client";

const STORAGE_KEY = "ultiu_wishlist";
const EVENT_NAME = "ultiu-wishlist-changed";

const EMPTY: string[] = [];

// Snapshot cache: useSyncExternalStore needs the same array back until the
// stored value actually changes, or React re-renders forever.
let cachedRaw: string | null = null;
let cachedIds: string[] = EMPTY;

/** Anything not a JSON array of strings (old formats, "null", edits) reads as empty or filtered. */
function parse(raw: string | null): string[] {
  if (!raw) return EMPTY;
  try {
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value) ? value.filter((x): x is string => typeof x === "string") : EMPTY;
  } catch {
    return EMPTY;
  }
}

function readWishlist(): string[] {
  if (typeof window === "undefined") return EMPTY;
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return EMPTY; // storage blocked (privacy mode, sandboxed iframe)
  }
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedIds = parse(raw);
  }
  return cachedIds;
}

function writeWishlist(ids: string[]) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(ids));
  } catch {
    return; // storage full or blocked: keep the page working
  }
  window.dispatchEvent(new Event(EVENT_NAME));
}

/** Client snapshot for useSyncExternalStore. */
export function getWishlist(): string[] {
  return readWishlist();
}

/** Server and hydration snapshot: always the same empty list. */
export function getServerWishlist(): string[] {
  return EMPTY;
}

/** Returns the new state (true = now saved) so callers can update UI immediately. */
export function toggleWishlist(productId: string): boolean {
  const current = readWishlist();
  const exists = current.includes(productId);
  writeWishlist(exists ? current.filter((id) => id !== productId) : [...current, productId]);
  return !exists;
}

export function subscribeWishlist(callback: () => void) {
  window.addEventListener(EVENT_NAME, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(EVENT_NAME, callback);
    window.removeEventListener("storage", callback);
  };
}
