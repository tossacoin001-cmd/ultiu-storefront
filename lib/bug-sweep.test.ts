/**
 * Regression tests for the 2026-12-10 bug sweep, written before the fixes.
 *
 * 1. Cart: clearing the quantity box and pressing Update deleted the item
 *    (reproduced on ultiusport.com); "1.5" or "abc" crashed the page.
 * 2. Email confirmation: the single-use code was sent twice (React runs
 *    effects twice in development), so the second call reported "expired";
 *    a failed call left "Confirming your email…" on screen forever.
 * 3. Customizer: a rejected upload (too big, wrong type) did nothing at all.
 * 4/5. Add to cart and placing an order had no error handling, so a backend
 *    failure crashed to a bare "Application error" screen or left the button
 *    stuck. There was no error page.
 *
 * Run: npm test
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { parseQuantity, MAX_LINE_QUANTITY } from "./quantity.ts";
import { onceForKey } from "./once.ts";
import { validateUpload } from "./customizer-config.ts";

const src = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

// ── 1. Cart quantity ──────────────────────────────────────────────────────

test("an empty quantity box is ignored, never read as 0 (which deletes the item)", () => {
  assert.equal(parseQuantity(""), null);
  assert.equal(parseQuantity("   "), null);
  assert.equal(parseQuantity(null), null);
});

test("junk quantities are ignored instead of crashing the cart", () => {
  for (const bad of ["abc", "1.5", "2e3", "NaN", "Infinity", "--1"]) {
    assert.equal(parseQuantity(bad), null, bad);
  }
});

test("whole numbers are accepted; 0 or below means remove", () => {
  assert.equal(parseQuantity("1"), 1);
  assert.equal(parseQuantity(" 3 "), 3);
  assert.equal(parseQuantity("0"), 0);
  assert.equal(parseQuantity("-4"), 0);
});

test("quantities are capped at a sane maximum per line", () => {
  assert.equal(parseQuantity("100000"), MAX_LINE_QUANTITY);
});

test("cart actions use parseQuantity and skip invalid input", () => {
  const cart = src("lib/data/cart.ts");
  assert.match(cart, /parseQuantity\(/);
  assert.doesNotMatch(cart, /Number\(formData\.get\("quantity"\)/);
});

// ── 2. Email confirmation runs once ───────────────────────────────────────

test("the same confirmation code is only ever sent once", async () => {
  let calls = 0;
  const confirm = (code: string) => {
    calls++;
    return Promise.resolve(`done:${code}`);
  };
  const a = onceForKey("confirm", "abc", confirm);
  const b = onceForKey("confirm", "abc", confirm);
  assert.equal(a, b, "second call reuses the first call's promise");
  assert.equal(await b, "done:abc");
  assert.equal(calls, 1);
  await onceForKey("confirm", "xyz", confirm);
  assert.equal(calls, 2, "a different code is a new call");
});

test("a failed attempt can be retried (failures aren't cached)", async () => {
  let calls = 0;
  const flaky = () => (++calls === 1 ? Promise.reject(new Error("network")) : Promise.resolve("ok"));
  await assert.rejects(onceForKey("flaky", "k", flaky));
  assert.equal(await onceForKey("flaky", "k", flaky), "ok");
  assert.equal(calls, 2);
});

test("verify page confirms once, handles failure, and sets no state in an effect", () => {
  const page = src("app/account/verify/page.tsx");
  assert.match(page, /onceForKey\(/);
  assert.match(page, /\.catch\(/);
  assert.match(page, /isNextNavigation\(err\)/, "a successful redirect isn't shown as an error");
  assert.doesNotMatch(page, /useEffect\(\(\) => \{\s*if \(!code\) \{\s*setError/);
});

// ── 3. Customizer upload feedback ─────────────────────────────────────────

test("uploads that are too big or the wrong type get a message, good ones pass", () => {
  assert.equal(validateUpload({ type: "image/png", size: 2 * 1024 * 1024 }), null);
  assert.match(validateUpload({ type: "image/gif", size: 1000 })!, /PNG, JPG or SVG/);
  assert.match(validateUpload({ type: "image/png", size: 11 * 1024 * 1024 })!, /10 MB/);
});

test("customizer shows upload errors and recovers when add to cart fails", () => {
  const c = src("components/customizer/customizer.tsx");
  assert.match(c, /validateUpload\(/);
  assert.match(c, /catch/);
  assert.match(c, /role="alert"/);
});

// ── 4/5. Add to cart, place order, error page ─────────────────────────────

test("add to cart reports failures to the shopper instead of crashing", () => {
  assert.match(src("lib/data/cart.ts"), /export async function addToCart\(\s*_prev/);
  const form = src("components/product-variant-form.tsx");
  assert.match(form, /useActionState\(addToCart/);
  assert.match(form, /role="alert"/);
});

test("placing an order never leaves the button stuck", () => {
  assert.match(src("lib/data/checkout.ts"), /try \{[\s\S]*sdk\.store\.cart\.complete/);
  const form = src("components/checkout-payment-form.tsx");
  assert.match(form, /catch/);
  // Next rejects the action promise to redirect on success: never swallow it.
  assert.match(form, /catch \(err\) \{\s*(\/\/.*\s*)*if \(isNextNavigation\(err\)\) return;/);
});

test("wishlist page tells the shopper when products can't load, instead of staying blank", () => {
  const page = src("app/wishlist/page.tsx");
  assert.match(page, /listProducts\(\)[\s\S]*\.catch\(/);
  assert.match(page, /role="alert"/);
});

test("the site has a branded error page with a retry", () => {
  assert.ok(existsSync(new URL("../app/error.tsx", import.meta.url)), "app/error.tsx exists");
  const page = src("app/error.tsx");
  assert.match(page, /^"use client"/);
  assert.match(page, /unstable_retry\(\)/, "retry re-fetches (this Next version's API)");
});
