"use client";

import { forwardRef, useId, useRef } from "react";
import type { PaddleSelections } from "@/lib/customizer-config";
import { buildPaddleGeometry } from "@/lib/paddle-geometry";

/**
 * Product-render paddle preview (docs/06-customizer-spec.md, "The live
 * preview"). Built to read as a photographed paddle, not an illustration.
 *
 *  - Shape and proportions come ONLY from lib/paddle-geometry.ts (a 16.25" x
 *    7.75" hybrid, 5.25" handle, 4.25" grip), which is tested against
 *    published dimensions of real paddles. Never hand-draw outline paths here.
 *  - A slab, not a sticker: a side wall offset behind the blade, a soft
 *    ambient shadow plus a tight contact shadow.
 *  - Surface stack, bottom to top: face color → print (graphic, text,
 *    brand mark) → carbon twill + grit texture → clear-coat light falloff →
 *    edge occlusion → thin rubber edge guard. Texture and light sit OVER the
 *    print so custom designs look printed under the finish.
 *  - Overgrip wrap: overlapping spiral bands on a shaded cylinder, finishing
 *    tape, flared butt cap.
 *
 * The face path doubles as a clip: graphics/text can be dragged, zoomed and
 * rotated, and anything outside the face is cropped away.
 */

const geo = buildPaddleGeometry();
const S = geo.unitsPerInch;
const VB = geo.viewBox;
const { face, grip, tape, cap, print } = geo;

/** Library art is authored for a face half-width of 98 units. */
const ART_SCALE = face.right / 98;

/**
 * Library graphics, drawn at face scale and meant to bleed off the edges
 * the way real paddle prints do. Coordinates are relative to face centre
 * at ART_SCALE 1: the face spans roughly x ±98, y -150…+150.
 */
function LibraryGraphic({ id, color }: { id: string; color: string }) {
  if (id === "bolt") {
    return (
      <g fill={color}>
        <path d="M-140 70 L44 -170 L14 -36 L140 -104 L-44 150 L-12 8 Z" opacity={0.92} />
        <path
          d="M-140 70 L44 -170 L14 -36 L140 -104 L-44 150 L-12 8 Z"
          transform="translate(14 -6)"
          fill="none"
          stroke={color}
          strokeWidth={1.5}
          opacity={0.45}
        />
      </g>
    );
  }
  if (id === "chevron") {
    return (
      <g fill={color}>
        {[0, 1, 2, 3].map((i) => {
          const y = 150 - i * 52;
          return (
            <path
              key={i}
              d={`M-130 ${y} L0 ${y - 74} L130 ${y} L130 ${y + 24} L0 ${y - 50} L-130 ${y + 24} Z`}
              opacity={1 - i * 0.24}
            />
          );
        })}
      </g>
    );
  }
  if (id === "wave") {
    return (
      <g fill="none" stroke={color} strokeLinecap="round">
        {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
          const y = -150 + i * 40;
          const a = 18 + (i % 3) * 6;
          return (
            <path
              key={i}
              d={`M-140 ${y} C-90 ${y - a} -50 ${y + a} 0 ${y} C50 ${y - a} 90 ${y + a} 140 ${y}`}
              strokeWidth={i % 2 ? 2 : 4}
              opacity={i % 2 ? 0.55 : 0.9}
            />
          );
        })}
      </g>
    );
  }
  return null;
}

function luminance(hex: string) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

/** Picks a legible mark color for a given face fill. */
function contrastColor(hex: string) {
  return luminance(hex) > 0.6 ? "#0D0F0E" : "#FFFFFF";
}

/**
 * Library graphics take the edge color when it reads against the face (a
 * coordinated two-tone paddle), else fall back to black or white.
 */
function graphicColor(faceHex: string, edgeHex: string) {
  return Math.abs(luminance(faceHex) - luminance(edgeHex)) > 0.3 ? edgeHex : contrastColor(faceHex);
}

type PaddlePreviewProps = {
  selections: PaddleSelections;
  /** Called with viewBox-space deltas while the user drags the graphic. */
  onGraphicMove?: (dx: number, dy: number) => void;
  /** Optional CSS max-height so the render fits the viewport (e.g. "calc(100svh - 15rem)"). */
  fitHeight?: string;
};

export const PaddlePreview = forwardRef<HTMLDivElement, PaddlePreviewProps>(
  function PaddlePreview({ selections, onGraphicMove, fitHeight }, ref) {
    const {
      edgeColor,
      faceColor,
      gripColor,
      graphicId,
      uploadedGraphicUrl,
      graphicTransform: t,
      text,
      textColor,
    } = selections;
    const markColor = contrastColor(faceColor);
    const artColor = graphicColor(faceColor, edgeColor);
    const hasGraphic = Boolean(uploadedGraphicUrl) || graphicId !== "none";
    const interactive = hasGraphic && Boolean(onGraphicMove);

    // Unique, url()-safe ids so two previews on one page never share defs.
    const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
    const id = (name: string) => `${name}-${uid}`;
    const url = (name: string) => `url(#${id(name)})`;

    const svgRef = useRef<SVGSVGElement>(null);
    const drag = useRef<{ pointerId: number; x: number; y: number } | null>(null);

    function onPointerDown(e: React.PointerEvent<SVGSVGElement>) {
      if (!interactive) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      drag.current = { pointerId: e.pointerId, x: e.clientX, y: e.clientY };
    }

    function onPointerMove(e: React.PointerEvent<SVGSVGElement>) {
      const d = drag.current;
      if (!d || d.pointerId !== e.pointerId || !svgRef.current) return;
      const rect = svgRef.current.getBoundingClientRect();
      // client px -> viewBox units; the larger ratio wins when the render
      // is height-capped and letterboxed (preserveAspectRatio "meet").
      const scale = Math.max(VB.w / rect.width, VB.h / rect.height);
      onGraphicMove?.((e.clientX - d.x) * scale, (e.clientY - d.y) * scale);
      d.x = e.clientX;
      d.y = e.clientY;
    }

    function onPointerEnd() {
      drag.current = null;
    }

    // Surface layers cover the face's bounding box; the blade clip trims them.
    const faceBox = { x: face.left, y: face.top, width: face.right - face.left, height: face.bottom - face.top };

    // Overgrip seams: overlapping bands rising left to right.
    const wrapPitch = 0.42 * S;
    const wrapRise = 0.26 * S;
    const wrapCount = Math.ceil(grip.h / wrapPitch) + 1;

    return (
      <div ref={ref} className="mx-auto w-full max-w-[320px] bg-transparent">
        <svg
          ref={svgRef}
          viewBox={`${VB.x} ${VB.y} ${VB.w} ${VB.h}`}
          className="block w-full select-none"
          overflow="visible"
          role="img"
          aria-label="Paddle preview"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerEnd}
          onPointerCancel={onPointerEnd}
          style={{
            maxHeight: fitHeight,
            touchAction: interactive ? "none" : undefined,
            cursor: interactive ? "grab" : undefined,
          }}
        >
          <defs>
            <clipPath id={id("blade")}>
              <path d={geo.bladePath} />
            </clipPath>
            <clipPath id={id("grip")}>
              <rect x={grip.x} y={grip.y} width={grip.w} height={grip.h + 1} />
            </clipPath>

            {/* Carbon 2x2 twill: diagonal stepped cells, light and dark. */}
            <pattern id={id("twill")} width={6} height={6} patternUnits="userSpaceOnUse">
              <rect width={6} height={6} fill="#000000" opacity={0.035} />
              <rect x={0} y={0} width={3} height={1.5} fill="#FFFFFF" opacity={0.07} />
              <rect x={1.5} y={1.5} width={3} height={1.5} fill="#FFFFFF" opacity={0.07} />
              <rect x={3} y={3} width={3} height={1.5} fill="#FFFFFF" opacity={0.07} />
              <rect x={4.5} y={4.5} width={1.5} height={1.5} fill="#FFFFFF" opacity={0.07} />
              <rect x={0} y={4.5} width={1.5} height={1.5} fill="#FFFFFF" opacity={0.07} />
            </pattern>
            {/* Raw-carbon grit: fine monochrome noise. */}
            <filter id={id("grit")} x="0" y="0" width="100%" height="100%">
              <feTurbulence type="fractalNoise" baseFrequency="1.4" numOctaves={2} seed={7} />
              <feColorMatrix type="saturate" values="0" />
              <feComponentTransfer>
                <feFuncA type="linear" slope="0.09" />
              </feComponentTransfer>
            </filter>

            {/* Clear-coat key light from the upper left, falling off low right. */}
            <linearGradient id={id("key")} x1="0.1" y1="0" x2="0.9" y2="1">
              <stop offset="0" stopColor="#FFFFFF" stopOpacity={0.2} />
              <stop offset="0.42" stopColor="#FFFFFF" stopOpacity={0} />
              <stop offset="0.7" stopColor="#000000" stopOpacity={0} />
              <stop offset="1" stopColor="#000000" stopOpacity={0.16} />
            </linearGradient>
            <filter id={id("soft")} x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation={9} />
            </filter>
            <filter id={id("ao")} x="-10%" y="-10%" width="120%" height="120%">
              <feGaussianBlur stdDeviation={5} />
            </filter>

            {/* Rubber edge guard: lit on the upper-left rim. */}
            <linearGradient id={id("guardLight")} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#FFFFFF" stopOpacity={0.35} />
              <stop offset="0.45" stopColor="#FFFFFF" stopOpacity={0.05} />
              <stop offset="1" stopColor="#000000" stopOpacity={0.25} />
            </linearGradient>

            {/* Cylinder shading for collar, grip and butt cap. */}
            <linearGradient id={id("cyl")} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor="#000000" stopOpacity={0.55} />
              <stop offset="0.18" stopColor="#000000" stopOpacity={0.1} />
              <stop offset="0.34" stopColor="#FFFFFF" stopOpacity={0.2} />
              <stop offset="0.5" stopColor="#FFFFFF" stopOpacity={0.04} />
              <stop offset="0.82" stopColor="#000000" stopOpacity={0.28} />
              <stop offset="1" stopColor="#000000" stopOpacity={0.6} />
            </linearGradient>
            {/* Overgrip perforations. */}
            <pattern id={id("perf")} width={4} height={4} patternUnits="userSpaceOnUse">
              <circle cx={2} cy={2} r={0.55} fill="#000000" opacity={0.35} />
            </pattern>

            {/* Studio shadows: wide ambient + tight contact. */}
            <filter id={id("shadow")} x="-40%" y="-15%" width="180%" height="135%">
              <feDropShadow dx="6" dy="22" stdDeviation="18" floodColor="#0D0F0E" floodOpacity={0.26} />
              <feDropShadow dx="1" dy="3" stdDeviation="2.5" floodColor="#0D0F0E" floodOpacity={0.3} />
            </filter>

            {/* Flips the logo's solid-black artwork to white for dark face colors. */}
            <filter id={id("invertMark")} x="-20%" y="-20%" width="140%" height="140%">
              <feColorMatrix
                type="matrix"
                values="-1 0 0 0 1  0 -1 0 0 1  0 0 -1 0 1  0 0 0 1 0"
              />
            </filter>
          </defs>

          <g filter={url("shadow")}>
            {/* ── Handle ─────────────────────────────────────────── */}
            {/* Butt cap */}
            <rect x={cap.x} y={cap.y} width={cap.w} height={cap.h} rx={cap.rx} fill={edgeColor} />
            <rect x={cap.x} y={cap.y} width={cap.w} height={cap.h} rx={cap.rx} fill={url("cyl")} />
            <rect x={cap.x} y={cap.y + cap.h * 0.72} width={cap.w} height={cap.h * 0.28} rx={cap.rx} fill="#000000" opacity={0.2} />

            {/* Wrap (runs 1 unit under the cap so no seam shows) */}
            <g clipPath={url("grip")}>
              <rect x={grip.x} y={grip.y} width={grip.w} height={grip.h + 1} fill={gripColor} />
              <rect x={grip.x} y={grip.y} width={grip.w} height={grip.h + 1} fill={url("perf")} />
              {Array.from({ length: wrapCount }, (_, i) => {
                const y = grip.y + tape.h + wrapRise + i * wrapPitch;
                const x0 = grip.x;
                const x1 = grip.x + grip.w;
                return (
                  <g key={i}>
                    {/* shadow under the overlapping band edge */}
                    <path d={`M${x0} ${y + 2.2} L${x1} ${y + 2.2 - wrapRise}`} stroke="#000000" strokeOpacity={0.28} strokeWidth={3} />
                    {/* the band edge itself, catching light */}
                    <path d={`M${x0} ${y} L${x1} ${y - wrapRise}`} stroke="#FFFFFF" strokeOpacity={0.14} strokeWidth={0.8} />
                  </g>
                );
              })}
              <rect x={grip.x} y={grip.y} width={grip.w} height={grip.h + 1} fill={url("cyl")} />
            </g>

            {/* Finishing tape at the top of the wrap */}
            <rect x={tape.x} y={tape.y} width={tape.w} height={tape.h} fill="#0D0F0E" />
            <rect x={tape.x} y={tape.y} width={tape.w} height={tape.h} fill={url("cyl")} />
            <rect x={tape.x} y={tape.y + 1.2} width={tape.w} height={1} fill="#FFFFFF" opacity={0.12} />

            {/* ── Blade ──────────────────────────────────────────── */}
            {/* Side wall: the paddle's thickness, seen just off-axis. */}
            <g transform={`translate(${geo.sideWall.dx} ${geo.sideWall.dy})`}>
              <path d={geo.bladePath} fill={edgeColor} />
              <path d={geo.bladePath} fill="#000000" opacity={0.45} />
            </g>

            {/* Throat collar: the edge guard's colour, shaded round */}
            <path d={geo.neckPath} fill={edgeColor} />
            <path d={geo.neckPath} fill={url("cyl")} />

            {/* Face */}
            <path d={geo.bladePath} fill={faceColor} />

            <g clipPath={url("blade")}>
              {/* Print: graphic (user-transformable) */}
              {hasGraphic && (
                <g
                  transform={`translate(${face.cx + t.x} ${face.cy + t.y}) rotate(${t.rotation}) scale(${t.scale * ART_SCALE})`}
                >
                  {uploadedGraphicUrl ? (
                    <image
                      href={uploadedGraphicUrl}
                      x={-110}
                      y={-110}
                      width={220}
                      height={220}
                      preserveAspectRatio="xMidYMid meet"
                    />
                  ) : (
                    <LibraryGraphic id={graphicId} color={artColor} />
                  )}
                </g>
              )}

              {/* Print: name / text */}
              {text && (
                <text
                  x={face.cx}
                  y={print.textY}
                  textAnchor="middle"
                  fontSize={print.textSize}
                  fontWeight={600}
                  fill={textColor}
                  // Knock-out outline in the face color keeps the name legible
                  // when it crosses a graphic of the same color.
                  stroke={faceColor}
                  strokeWidth={3.5}
                  strokeLinejoin="round"
                  paintOrder="stroke"
                  style={{ fontFamily: "var(--font-headline), sans-serif", letterSpacing: 1.5 }}
                >
                  {text.slice(0, 16)}
                </text>
              )}

              {/* Print: fixed ULTIU brand mark (public/logo.png), on every paddle */}
              <image
                href="/logo.png"
                x={print.markCX - print.markW / 2}
                y={print.markCY - print.markH / 2}
                width={print.markW}
                height={print.markH}
                preserveAspectRatio="xMidYMid meet"
                filter={markColor === "#FFFFFF" ? url("invertMark") : undefined}
              />

              {/* Surface: carbon twill + grit, over the print */}
              <rect {...faceBox} fill={url("twill")} />
              <rect {...faceBox} filter={url("grit")} />

              {/* Finish: key light falloff and a soft clear-coat sheen */}
              <rect {...faceBox} fill={url("key")} />
              <path
                d={`M${face.left} ${face.top + 3.6 * S} L${face.left + 2.6 * S} ${face.top} L${face.left + 4.1 * S} ${face.top} L${face.left} ${face.top + 5.6 * S} Z`}
                fill="#FFFFFF"
                opacity={0.09}
                filter={url("soft")}
              />

              {/* Edge occlusion where the face meets the guard */}
              <path
                d={geo.bladePath}
                fill="none"
                stroke="#000000"
                strokeOpacity={0.22}
                strokeWidth={16}
                filter={url("ao")}
              />

              {/* Edge guard: dark seam, rubber guard, rim light (stroke is
                  centred on the outline; the blade clip keeps the inner half) */}
              <path d={geo.guardPath} fill="none" stroke="#000000" strokeOpacity={0.35} strokeWidth={geo.edgeGuardWidth * 2 + 2} />
              <path d={geo.guardPath} fill="none" stroke={edgeColor} strokeWidth={geo.edgeGuardWidth * 2} />
              <path d={geo.guardPath} fill="none" stroke={url("guardLight")} strokeWidth={geo.edgeGuardWidth * 2} />
            </g>
          </g>
        </svg>
      </div>
    );
  }
);
