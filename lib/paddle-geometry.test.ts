/**
 * Paddle realism tests. Written BEFORE the geometry: they pin the customizer
 * render to real paddles so it can never drift into "toy", "too long",
 * "too fat", "too thin" or "generic" again.
 *
 * Every measurement is taken from the SVG path strings the preview actually
 * renders (parsed and flattened by lib/paddle-measure.ts), converted to
 * inches, never from the spec numbers that generated them.
 *
 * Two kinds of reference:
 *  - published dimensions of real paddles (REFERENCE_PADDLES, with sources)
 *  - the face silhouette of a JOOLA Perseus, measured row by row from a
 *    front-on product photo (lib/reference-profiles.ts)
 *
 * Run: npm test
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  PADDLE_SPEC,
  REFERENCE_PADDLES,
  USA_PICKLEBALL,
  buildPaddleGeometry,
} from "./paddle-geometry.ts";
import { measure, parsePath, profileError, type Pt, type Seg } from "./paddle-measure.ts";
import { JOOLA_PERSEUS_FACE_PROFILE } from "./reference-profiles.ts";

const geo = buildPaddleGeometry(PADDLE_SPEC);
const S = geo.unitsPerInch;
const m = measure(geo);
const { widthAt, silhouetteAt, bbox } = m;
const renderedLength = m.length;
const renderedWidth = m.width;
const faceBottomIn = m.faceBottom;

const near = (actual: number, expected: number, tol: number, what: string) =>
  assert.ok(
    Math.abs(actual - expected) <= tol,
    `${what}: got ${actual.toFixed(3)}", expected ${expected}" ±${tol}"`
  );
const within = (v: number, lo: number, hi: number, what: string) =>
  assert.ok(v >= lo && v <= hi, `${what}: ${v.toFixed(3)} not in [${lo}, ${hi}]`);

const refs = REFERENCE_PADDLES;
const refMin = (k: "length" | "width" | "handleLength") => Math.min(...refs.map((r) => r[k]));
const refMax = (k: "length" | "width" | "handleLength") => Math.max(...refs.map((r) => r[k]));

/** Where the straight, full-width side ends (inches from the top). */
function straightSideEnd() {
  let end = 0;
  for (let y = 0; y < faceBottomIn; y += 0.01) {
    if (Math.abs(widthAt(y) - PADDLE_SPEC.width) < 0.005) end = y;
  }
  return end;
}

// ── 1. Legal ──────────────────────────────────────────────────────────────

test("is a legal paddle under USA Pickleball rules (length ≤ 17\", length + width ≤ 24\")", () => {
  assert.ok(renderedLength <= USA_PICKLEBALL.maxLength);
  assert.ok(renderedLength + renderedWidth <= USA_PICKLEBALL.maxLengthPlusWidth);
});

// ── 2. Real-world proportions, measured from the rendered paths ──────────

test("reference set is sourced, real paddles", () => {
  assert.ok(refs.length >= 3);
  for (const r of refs) assert.match(r.source, /^https:\/\//, `${r.name} has a source URL`);
});

test("rendered overall length matches the spec and sits inside the real-paddle range", () => {
  near(renderedLength, PADDLE_SPEC.length, 0.02, "overall length");
  within(renderedLength, refMin("length"), refMax("length"), "overall length vs references");
});

test("rendered width matches the spec and sits inside the real-paddle range (not too thin, not too fat)", () => {
  near(renderedWidth, PADDLE_SPEC.width, 0.02, "overall width");
  within(renderedWidth, refMin("width"), refMax("width"), "width vs references");
});

test("length-to-width ratio is between the widest and longest real shapes", () => {
  const ratios = refs.map((r) => r.length / r.width);
  within(renderedLength / renderedWidth, Math.min(...ratios), Math.max(...ratios), "L/W ratio");
});

test("handle length (throat to butt end) matches spec and real paddles", () => {
  const handle = bbox.maxY - faceBottomIn;
  near(handle, PADDLE_SPEC.handleLength, 0.03, "handle length");
  within(handle, refMin("handleLength"), refMax("handleLength"), "handle vs references");
});

test("handle is about a third of the paddle (real range 28–36%)", () => {
  within((bbox.maxY - faceBottomIn) / renderedLength, 0.28, 0.36, "handle share");
});

test("grip width matches a real 4.25\" grip circumference seen front-on (≈ C/π)", () => {
  const midGrip = (geo.grip.y + geo.grip.h / 2) / S;
  near(widthAt(midGrip), PADDLE_SPEC.gripCircumference / Math.PI, 0.03, "grip width");
});

test("grip is a slim handle: 15–20% of the face width", () => {
  const midGrip = (geo.grip.y + geo.grip.h / 2) / S;
  within(widthAt(midGrip) / renderedWidth, 0.15, 0.2, "grip/face width");
});

test("butt cap flares slightly past the grip (≤ 0.25\" wider), no blob", () => {
  const grip = geo.grip.w / S;
  const cap = geo.cap.w / S;
  assert.ok(cap > grip, "cap wider than grip");
  assert.ok(cap - grip <= 0.25, `cap flare ${(cap - grip).toFixed(2)}" too big`);
  within(geo.cap.h / S, 0.3, 0.5, "cap height");
});

test("edge guard is a thin rim, 0.15–0.3\" seen from the front", () => {
  within(geo.edgeGuardWidth / S, 0.15, 0.3, "edge guard");
});

// ── 3. Shape: matches a real paddle, straight, symmetric, smooth ─────────

test("face silhouette matches the measured JOOLA Perseus within 4% of width at every height", () => {
  const { maxErr, at } = profileError(geo, JOOLA_PERSEUS_FACE_PROFILE);
  assert.ok(maxErr <= 0.04, `off by ${(100 * maxErr).toFixed(1)}% of width at u=${at.toFixed(3)}`);
});

test("face has straight parallel sides at full width for at least 40% of its length", () => {
  let straight = 0;
  const step = 0.05;
  for (let y = 0; y < faceBottomIn; y += step) {
    if (Math.abs(widthAt(y) - PADDLE_SPEC.width) < 0.01) straight += step;
  }
  assert.ok(straight / faceBottomIn >= 0.4, `straight sides cover ${(100 * straight / faceBottomIn).toFixed(0)}%`);
});

test("top is a rounded dome, not boxy and not pointed: full width reached 1.75–2.75\" down", () => {
  let y = 0;
  while (widthAt(y) < PADDLE_SPEC.width - 0.01) y += 0.01;
  within(y, 1.75, 2.75, "top corner height");
  const top = silhouetteAt(0.005)!;
  assert.ok(top[1] - top[0] >= 0.3, "has a short flat crown, not a point");
});

test("silhouette is mirror-symmetric about the centre line", () => {
  for (let y = 0.05; y < renderedLength; y += 0.1) {
    const e = silhouetteAt(y);
    if (!e) continue;
    assert.ok(Math.abs(e[0] + e[1]) < 0.01, `asymmetric at y=${y.toFixed(2)}"`);
  }
});

test("silhouette widens from the top to the straight band, then only narrows to the grip", () => {
  const gripTop = geo.grip.y / S;
  let prev = 0;
  let narrowing = false;
  for (let y = 0.01; y < gripTop + 0.5; y += 0.02) {
    const w = widthAt(y);
    if (!narrowing && w < prev - 0.001) narrowing = true;
    if (narrowing) {
      assert.ok(w <= prev + 0.001, `widens again at y=${y.toFixed(2)}" (${prev.toFixed(3)} → ${w.toFixed(3)})`);
    }
    prev = w;
  }
});

test("face tapers into the throat over 2.75–3.75\" (the JOOLA/Selkirk shoulder), not a short notch", () => {
  within(faceBottomIn - straightSideEnd(), 2.75, 3.75, "taper length");
});

test("no ledge at the bottom of the face: the taper narrows gradually (≤ 4\" of width per inch of height)", () => {
  const step = 0.02;
  for (let y = 2.75; y < faceBottomIn - step; y += step) {
    const slope = (widthAt(y) - widthAt(y + step)) / step;
    assert.ok(slope <= 4, `ledge at y=${y.toFixed(2)}": width drops ${slope.toFixed(1)}"/in`);
  }
});

test("shoulders taper on a diagonal: halfway down the taper the face is 55–80% of full width", () => {
  const mid = (straightSideEnd() + faceBottomIn) / 2;
  within(widthAt(mid) / PADDLE_SPEC.width, 0.55, 0.8, "mid-taper width share");
});

test("throat meets the face 1.8–2.4\" wide and tapers to the grip", () => {
  within(widthAt(faceBottomIn + 0.05), 1.8, 2.4, "throat width");
});

test("outline has no kinks: every curve joins its neighbour tangentially", () => {
  const segs = parsePath(geo.bladePath).filter((s) => !s.closing);
  const dir = (a: Pt, b: Pt) => Math.atan2(b.y - a.y, b.x - a.x);
  const endDir = (s: Seg) => (s.kind === "L" ? dir(s.p0, s.p3) : dir(s.p2!, s.p3));
  const startDir = (s: Seg) => (s.kind === "L" ? dir(s.p0, s.p3) : dir(s.p0, s.p1!));
  for (let k = 0; k < segs.length - 1; k++) {
    let diff = Math.abs(endDir(segs[k]) - startDir(segs[k + 1]));
    if (diff > Math.PI) diff = 2 * Math.PI - diff;
    assert.ok(diff < (3 * Math.PI) / 180, `kink of ${((diff * 180) / Math.PI).toFixed(1)}° at join ${k}`);
  }
});

// ── 4. Print layout ───────────────────────────────────────────────────────

test("name text and brand mark sit on the face, mark low and centred below the text", () => {
  const f = geo.face;
  assert.equal(geo.print.markCX, f.cx);
  assert.ok(geo.print.markCY > geo.print.textY, "mark below text");
  assert.ok(geo.print.markCY + geo.print.markH / 2 < f.bottom - 0.25 * S, "mark clear of the bottom edge");
  assert.ok(geo.print.markCY > f.top + (f.bottom - f.top) * (2 / 3), "mark in the lower third");
  const [lo, hi] = silhouetteAt(geo.print.markCY / S)!;
  assert.ok((hi - lo) * S > geo.print.markW + 0.5 * S, "mark fits inside the face width");
  const [tlo, thi] = silhouetteAt(geo.print.textY / S)!;
  assert.ok((thi - tlo) >= 5, "a 16-character name has room on the face");
});

// ── 5. The preview really uses this geometry ──────────────────────────────

test("viewBox holds the whole paddle with a margin", () => {
  const v = geo.viewBox;
  assert.ok(v.x <= bbox.minX * S - 0.3 * S && v.x + v.w >= bbox.maxX * S + 0.3 * S);
  assert.ok(v.y <= bbox.minY * S - 0.3 * S && v.y + v.h >= bbox.maxY * S + 0.3 * S);
});

test("paddle-preview.tsx renders from this module, with no hand-drawn path data", () => {
  const src = readFileSync(new URL("../components/customizer/paddle-preview.tsx", import.meta.url), "utf8");
  assert.match(src, /buildPaddleGeometry\(/);
  assert.doesNotMatch(src, /"M\s*\d+\s+\d+\s+L/, "no hard-coded outline paths in the preview");
});
