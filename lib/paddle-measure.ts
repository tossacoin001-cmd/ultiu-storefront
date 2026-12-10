/**
 * Measures the paddle the preview actually renders: parses the SVG path
 * strings from buildPaddleGeometry, flattens them, and reports widths in
 * inches. Used by lib/paddle-geometry.test.ts.
 */
import type { PaddleGeometry } from "./paddle-geometry.ts";

export type Pt = { x: number; y: number };
export type Seg = { kind: "L" | "C"; p0: Pt; p1?: Pt; p2?: Pt; p3: Pt; closing?: boolean };

/** Parses absolute M/L/C/Z paths (all the geometry module emits). */
export function parsePath(d: string): Seg[] {
  const tokens = d.match(/[MLCZ]|-?\d*\.?\d+(?:e-?\d+)?/gi) ?? [];
  const segs: Seg[] = [];
  let i = 0;
  let cur: Pt = { x: 0, y: 0 };
  let start: Pt = { x: 0, y: 0 };
  const num = () => Number(tokens[i++]);
  while (i < tokens.length) {
    const cmd = tokens[i++];
    if (cmd === "M") {
      cur = { x: num(), y: num() };
      start = cur;
    } else if (cmd === "L") {
      const p3 = { x: num(), y: num() };
      segs.push({ kind: "L", p0: cur, p3 });
      cur = p3;
    } else if (cmd === "C") {
      const p1 = { x: num(), y: num() };
      const p2 = { x: num(), y: num() };
      const p3 = { x: num(), y: num() };
      segs.push({ kind: "C", p0: cur, p1, p2, p3 });
      cur = p3;
    } else if (cmd === "Z") {
      if (cur.x !== start.x || cur.y !== start.y) {
        segs.push({ kind: "L", p0: cur, p3: start, closing: true });
      }
      cur = start;
    } else {
      throw new Error(`Unexpected path token ${cmd}`);
    }
  }
  return segs;
}

export function flatten(segs: Seg[], steps = 60): Pt[] {
  const pts: Pt[] = [];
  for (const s of segs) {
    if (s.kind === "L") {
      pts.push(s.p0, s.p3);
      continue;
    }
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      const u = 1 - t;
      pts.push({
        x: u * u * u * s.p0.x + 3 * u * u * t * s.p1!.x + 3 * u * t * t * s.p2!.x + t * t * t * s.p3.x,
        y: u * u * u * s.p0.y + 3 * u * u * t * s.p1!.y + 3 * u * t * t * s.p2!.y + t * t * t * s.p3.y,
      });
    }
  }
  return pts;
}

/** Horizontal extent [minX, maxX] of a closed polygon at height y, or null. */
export function extentAt(poly: Pt[], y: number): [number, number] | null {
  const xs: number[] = [];
  for (let k = 0; k < poly.length; k++) {
    const a = poly[k];
    const b = poly[(k + 1) % poly.length];
    if ((a.y <= y && b.y > y) || (b.y <= y && a.y > y)) {
      xs.push(a.x + ((y - a.y) / (b.y - a.y)) * (b.x - a.x));
    }
  }
  return xs.length ? [Math.min(...xs), Math.max(...xs)] : null;
}

export function rectPoly(r: { x: number; y: number; w: number; h: number }): Pt[] {
  return [
    { x: r.x, y: r.y },
    { x: r.x + r.w, y: r.y },
    { x: r.x + r.w, y: r.y + r.h },
    { x: r.x, y: r.y + r.h },
  ];
}

/** The rendered silhouette (blade + collar + grip + cap), in inches. */
export function measure(geo: PaddleGeometry) {
  const S = geo.unitsPerInch;
  const parts = [
    flatten(parsePath(geo.bladePath)),
    flatten(parsePath(geo.neckPath)),
    rectPoly(geo.grip),
    rectPoly(geo.cap),
  ];

  function silhouetteAt(yIn: number): [number, number] | null {
    let lo = Infinity;
    let hi = -Infinity;
    for (const p of parts) {
      const e = extentAt(p, yIn * S);
      if (e) {
        lo = Math.min(lo, e[0]);
        hi = Math.max(hi, e[1]);
      }
    }
    return lo === Infinity ? null : [lo / S, hi / S];
  }
  const widthAt = (yIn: number) => {
    const e = silhouetteAt(yIn);
    return e ? e[1] - e[0] : 0;
  };

  const all = parts.flat();
  const bbox = {
    minX: Math.min(...all.map((p) => p.x)) / S,
    maxX: Math.max(...all.map((p) => p.x)) / S,
    minY: Math.min(...all.map((p) => p.y)) / S,
    maxY: Math.max(...all.map((p) => p.y)) / S,
  };
  return {
    silhouetteAt,
    widthAt,
    bbox,
    length: bbox.maxY - bbox.minY,
    width: bbox.maxX - bbox.minX,
    faceBottom: geo.face.bottom / S,
  };
}

/**
 * Worst-case difference between this paddle's face and a reference face
 * profile, both normalised (u: top → throat, w: width / full width).
 */
export function profileError(
  geo: PaddleGeometry,
  profile: ReadonlyArray<readonly [number, number]>
): { maxErr: number; at: number } {
  const m = measure(geo);
  let maxErr = 0;
  let at = 0;
  for (const [u, w] of profile) {
    const ours = m.widthAt(u * m.faceBottom) / m.width;
    const err = Math.abs(ours - w);
    if (err > maxErr) {
      maxErr = err;
      at = u;
    }
  }
  return { maxErr, at };
}
