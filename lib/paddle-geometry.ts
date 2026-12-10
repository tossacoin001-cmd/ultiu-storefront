/**
 * Paddle geometry for the customizer render, derived from real paddle
 * dimensions in inches. The preview draws ONLY what this module returns,
 * and lib/paddle-geometry.test.ts measures the emitted SVG paths against
 * the reference paddles below. Change a number here, run `npm test`.
 *
 * Coordinates: viewBox units, origin at the paddle's top centre, y down.
 */

export const USA_PICKLEBALL = {
  /** Rule 2.E.3: length incl. edge guard and butt cap. */
  maxLength: 17,
  /** Rule 2.E.3: length + width, incl. edge guard and butt cap. */
  maxLengthPlusWidth: 24,
  source: "https://playpickleball.com/2025-usa-pickleball-rules-section-2-court-and-equipment",
} as const;

export type ReferencePaddle = {
  name: string;
  shape: "standard" | "wide-body" | "hybrid" | "elongated";
  length: number;
  width: number;
  handleLength: number;
  gripCircumference: number;
  source: string;
};

/** Published specs of real paddles: the envelope the render must stay in. */
export const REFERENCE_PADDLES: ReferencePaddle[] = [
  {
    name: "JOOLA Perseus (16mm)",
    shape: "elongated",
    length: 16.5,
    width: 7.5,
    handleLength: 5.5,
    gripCircumference: 4.25,
    source: "https://pickleballcentral.com/joola-perseus-pro-3s-dual-16mm-pickleball-paddle/",
  },
  {
    name: "Selkirk Vanguard Power Air Invikta",
    shape: "elongated",
    length: 16.5,
    width: 7.375,
    handleLength: 5.25,
    gripCircumference: 4.25,
    source:
      "https://www.selkirk.com/blogs/selkirk-insider/the-vanguard-power-air-reviews-technology-specs-more",
  },
  {
    name: "Selkirk Vanguard Power Air Epic",
    shape: "wide-body",
    length: 15.5,
    width: 8,
    handleLength: 5.25,
    gripCircumference: 4.25,
    source:
      "https://www.selkirk.com/blogs/selkirk-insider/the-vanguard-power-air-reviews-technology-specs-more",
  },
  {
    name: "Typical standard paddle",
    shape: "standard",
    length: 16,
    width: 8,
    handleLength: 5,
    gripCircumference: 4.25,
    source: "https://pickleballcentral.com/paddle-guide/",
  },
];

export type PaddleSpec = {
  name: string;
  /** Overall, top of edge guard to end of butt cap. */
  length: number;
  /** Overall, across the edge guard. */
  width: number;
  /** Throat (where the handle meets the face) to the butt end. */
  handleLength: number;
  gripCircumference: number;
  /** Top corners are quarter-ellipses: how far in from the side they reach… */
  topCornerWidth: number;
  /** …and how far down from the top. Real faces are domed, not boxy. */
  topCornerHeight: number;
  /**
   * Height over which the face narrows from full width into the throat.
   * Real paddles sweep in gradually (a shoulder), never a flat ledge.
   */
  taperLength: number;
  /** Face width at the shoulder's inflection, where convex turns concave. */
  shoulderWidth: number;
  /** Height of that inflection above the throat. */
  shoulderHeight: number;
  /** Steepness at the inflection: half-width lost per unit of height. */
  shoulderSlope: number;
  /** Bezier handle fractions shaping the shoulder (fitted, see tests). */
  shoulderHandles: { aIn: number; aOut: number; bOut: number; bIn: number };
  /** Width where the face meets the handle. */
  throatWidth: number;
  /** Throat collar: tapers from throatWidth to collarWidth. */
  collarLength: number;
  collarWidth: number;
  capLength: number;
  capWidth: number;
  /** Rubber edge guard, as seen from the front. */
  edgeGuard: number;
  /** Finishing tape at the top of the grip wrap. */
  tapeLength: number;
  /** Core thickness (16mm), drawn as the side wall. */
  thickness: number;
};

/**
 * ULTIU paddle: a hybrid, the middle of the reference envelope. Not as
 * narrow as an elongated (7.375–7.5"), not as squat as a wide-body
 * (15.5" x 8"). Swap or add shapes here when the dormant `shape` option in
 * customizer-config goes live.
 */
export const PADDLE_SPEC: PaddleSpec = {
  name: "ULTIU Hybrid",
  length: 16.25,
  width: 7.75,
  handleLength: 5.25,
  gripCircumference: 4.25,
  // Outline shape: fitted to the JOOLA Perseus face profile measured from a
  // product photo (lib/reference-profiles.ts); worst-case gap 2.7% of width.
  topCornerWidth: 3.6,
  topCornerHeight: 2.69,
  taperLength: 3.34,
  shoulderWidth: 3.2,
  shoulderHeight: 0.75,
  shoulderSlope: 1.37,
  shoulderHandles: { aIn: 0.45, aOut: 0.45, bOut: 0.25, bIn: 0.3 },
  throatWidth: 2.2,
  collarLength: 0.45,
  collarWidth: 1.45,
  capLength: 0.4,
  capWidth: 1.55,
  edgeGuard: 0.2,
  tapeLength: 0.3,
  thickness: 0.63,
};

/** Bezier handle length for a quarter circle. */
const K = 0.5523;

type Rect = { x: number; y: number; w: number; h: number };

export type PaddleGeometry = {
  unitsPerInch: number;
  spec: PaddleSpec;
  viewBox: Rect;
  /** Closed face outline (outer edge of the edge guard), ends at the throat. */
  bladePath: string;
  /** Open path along the face perimeter for the edge guard stroke. */
  guardPath: string;
  /** Throat collar, overlapping the blade slightly. */
  neckPath: string;
  grip: Rect;
  tape: Rect;
  cap: Rect & { rx: number };
  /** Visible edge-guard width; stroke the guard path at twice this, clipped to the blade. */
  edgeGuardWidth: number;
  /** Side-wall offset for the paddle's thickness, seen just off-axis. */
  sideWall: { dx: number; dy: number };
  face: { cx: number; cy: number; top: number; bottom: number; left: number; right: number };
  print: {
    textY: number;
    textSize: number;
    markCX: number;
    markCY: number;
    markW: number;
    markH: number;
  };
};

/** Real logo.png is 201 x 155. */
const LOGO_ASPECT = 155 / 201;

export function buildPaddleGeometry(spec: PaddleSpec = PADDLE_SPEC, unitsPerInch = 30): PaddleGeometry {
  const S = unitsPerInch;
  const n = (v: number) => Number((v * S).toFixed(3));
  const pt = (x: number, y: number) => `${n(x)} ${n(y)}`;

  const hw = spec.width / 2;
  const cx = spec.topCornerWidth; // top corner, horizontal reach
  const cy = spec.topCornerHeight; // top corner, vertical reach
  const tw = spec.throatWidth / 2;
  const throatY = spec.length - spec.handleLength;
  const sideEnd = throatY - spec.taperLength; // straight side stops here

  // The shoulder: a convex sweep (A) from the straight side to an
  // inflection point P, then a concave sweep (B) down into the throat.
  // A and B share P's tangent (a diagonal), so the outline is smooth with
  // no ledge.
  const P = { x: spec.shoulderWidth / 2, y: throatY - spec.shoulderHeight };
  const dl = Math.hypot(spec.shoulderSlope, 1);
  const d = { x: -spec.shoulderSlope / dl, y: 1 / dl }; // inward and down (right side)
  const h = spec.shoulderHandles;
  const aIn = h.aIn * (P.y - sideEnd); // A's handle off the straight side
  const aOut = h.aOut * Math.hypot(hw - P.x, P.y - sideEnd); // A's handle into P
  const bOut = h.bOut * Math.hypot(P.x - tw, spec.shoulderHeight); // B's handle out of P
  const bIn = h.bIn * spec.shoulderHeight * 2; // B's handle into the throat
  const A1 = { x: hw, y: sideEnd + aIn };
  const A2 = { x: P.x - d.x * aOut, y: P.y - d.y * aOut };
  const B1 = { x: P.x + d.x * bOut, y: P.y + d.y * bOut };
  const B2 = { x: tw, y: throatY - bIn };

  // Clockwise from the left throat; the closing Z crosses the throat
  // (hidden under the collar), so every visible join is tangent.
  const perimeter = [
    `M${pt(-tw, throatY)}`,
    `C${pt(-B2.x, B2.y)} ${pt(-B1.x, B1.y)} ${pt(-P.x, P.y)}`,
    `C${pt(-A2.x, A2.y)} ${pt(-A1.x, A1.y)} ${pt(-hw, sideEnd)}`,
    `L${pt(-hw, cy)}`,
    `C${pt(-hw, cy - K * cy)} ${pt(-(hw - cx) - K * cx, 0)} ${pt(-(hw - cx), 0)}`,
    `L${pt(hw - cx, 0)}`,
    `C${pt(hw - cx + K * cx, 0)} ${pt(hw, cy - K * cy)} ${pt(hw, cy)}`,
    `L${pt(hw, sideEnd)}`,
    `C${pt(A1.x, A1.y)} ${pt(A2.x, A2.y)} ${pt(P.x, P.y)}`,
    `C${pt(B1.x, B1.y)} ${pt(B2.x, B2.y)} ${pt(tw, throatY)}`,
  ].join(" ");

  const cw = spec.collarWidth / 2;
  const collarTop = throatY - 0.04; // tuck under the blade
  const collarBottom = throatY + spec.collarLength;
  const midC = (collarTop + collarBottom) / 2;
  const neckPath = [
    `M${pt(-tw, collarTop)}`,
    `L${pt(tw, collarTop)}`,
    `C${pt(tw, midC)} ${pt(cw, midC)} ${pt(cw, collarBottom)}`,
    `L${pt(-cw, collarBottom)}`,
    `C${pt(-cw, midC)} ${pt(-tw, midC)} ${pt(-tw, collarTop)}`,
    "Z",
  ].join(" ");

  const gw = spec.gripCircumference / Math.PI;
  const capTop = spec.length - spec.capLength;
  const grip = { x: n(-gw / 2), y: n(collarBottom), w: n(gw), h: n(capTop - collarBottom) };
  const tape = { x: n(-gw / 2 - 0.01), y: grip.y, w: n(gw + 0.02), h: n(spec.tapeLength) };
  const cap = {
    x: n(-spec.capWidth / 2),
    y: n(capTop),
    w: n(spec.capWidth),
    h: n(spec.capLength),
    rx: n(0.15),
  };

  const margin = 0.6;
  const markW = 1.15;
  return {
    unitsPerInch: S,
    spec,
    viewBox: {
      x: n(-hw - margin),
      y: n(-margin),
      w: n(spec.width + 2 * margin),
      h: n(spec.length + 2 * margin),
    },
    bladePath: `${perimeter} Z`,
    guardPath: perimeter,
    neckPath,
    grip,
    tape,
    cap,
    edgeGuardWidth: n(spec.edgeGuard),
    sideWall: { dx: n(spec.thickness * 0.16), dy: n(spec.thickness * 0.13) },
    face: { cx: 0, cy: n((throatY - 1) / 2), top: 0, bottom: n(throatY), left: n(-hw), right: n(hw) },
    print: {
      textY: n(throatY - 3.05),
      textSize: n(0.72),
      markCX: 0,
      markCY: n(throatY - 1.9),
      markW: n(markW),
      markH: n(markW * LOGO_ASPECT),
    },
  };
}
