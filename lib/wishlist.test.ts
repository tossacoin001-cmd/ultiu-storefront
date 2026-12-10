/**
 * Wishlist store tests. Written before the fix for two bugs found on the
 * live site (2026-12-10):
 *  1. A non-array value in localStorage ("null", an object, an old format)
 *     crashed every page with a heart: "r.includes is not a function".
 *  2. useWishlist copied storage into state inside an effect, so hearts and
 *     the header badge rendered empty first and then flipped (lint:
 *     react-hooks/set-state-in-effect). The fix reads the store through
 *     useSyncExternalStore, which needs a snapshot that keeps the same
 *     reference until the data changes, or React re-renders forever.
 *
 * Run: npm test
 */
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Minimal browser stand-in: localStorage + window events.
const store = new Map<string, string>();
const fakeWindow = Object.assign(new EventTarget(), {
  localStorage: {
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: (k: string, v: string) => void store.set(k, String(v)),
    removeItem: (k: string) => void store.delete(k),
  },
});
(globalThis as unknown as { window: unknown }).window = fakeWindow;

const { getWishlist, getServerWishlist, toggleWishlist, subscribeWishlist } = await import(
  "./wishlist.ts"
);
const KEY = "ultiu_wishlist";

beforeEach(() => store.clear());

test("empty storage reads as an empty list", () => {
  assert.deepEqual(getWishlist(), []);
});

for (const bad of ["null", '{"oops":1}', '"prod_1"', "42", "not json", "[1, null, {}]"]) {
  test(`unexpected stored value ${bad} reads as a list of strings, never crashes`, () => {
    store.set(KEY, bad);
    const ids = getWishlist();
    assert.ok(Array.isArray(ids), "always an array");
    assert.ok(ids.every((x: unknown) => typeof x === "string"), "only product ids");
    assert.doesNotThrow(() => ids.includes("prod_1"));
  });
}

test("keeps valid ids from a partly bad list", () => {
  store.set(KEY, '["prod_1", 7, "prod_2", null]');
  assert.deepEqual(getWishlist(), ["prod_1", "prod_2"]);
});

test("toggle adds, then removes, and reports the new state", () => {
  assert.equal(toggleWishlist("prod_1"), true);
  assert.deepEqual(getWishlist(), ["prod_1"]);
  assert.equal(toggleWishlist("prod_1"), false);
  assert.deepEqual(getWishlist(), []);
});

test("toggle recovers from bad stored data instead of crashing", () => {
  store.set(KEY, '{"oops":1}');
  assert.doesNotThrow(() => toggleWishlist("prod_1"));
  assert.deepEqual(getWishlist(), ["prod_1"]);
});

test("snapshot keeps the same reference until the wishlist changes (useSyncExternalStore contract)", () => {
  store.set(KEY, '["prod_1"]');
  const a = getWishlist();
  assert.equal(getWishlist(), a, "same array while nothing changed");
  toggleWishlist("prod_2");
  const b = getWishlist();
  assert.notEqual(b, a, "new array after a change");
  assert.deepEqual(b, ["prod_1", "prod_2"]);
  assert.equal(getWishlist(), b);
});

test("server snapshot is a stable empty list", () => {
  assert.deepEqual(getServerWishlist(), []);
  assert.equal(getServerWishlist(), getServerWishlist());
});

test("subscribers hear changes from this tab and other tabs, and can unsubscribe", () => {
  let calls = 0;
  const unsubscribe = subscribeWishlist(() => calls++);
  toggleWishlist("prod_1");
  assert.equal(calls, 1, "same-tab change");
  fakeWindow.dispatchEvent(new Event("storage"));
  assert.equal(calls, 2, "other-tab change");
  unsubscribe();
  toggleWishlist("prod_1");
  assert.equal(calls, 2, "no calls after unsubscribe");
});

test("useWishlist reads through useSyncExternalStore, not setState in an effect", () => {
  const src = readFileSync(new URL("./use-wishlist.ts", import.meta.url), "utf8");
  assert.match(src, /useSyncExternalStore\(\s*subscribeWishlist,\s*getWishlist,\s*getServerWishlist\s*\)/);
  assert.doesNotMatch(src, /useEffect|useState/);
});
