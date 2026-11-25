import type { BadgeCorner } from "../../schema/labeler-rules";

/**
 * Geometry of a diagonal banner (specs/04-action/diagonal-banner/spec.md §1.3, §1.4).
 *
 * Pure and DOM-free, so the content-script renderer, the editor preview and the action-card
 * thumbnail all draw the same shape.
 */

export type Point = [number, number];

export interface DiagonalLayoutInput {
  corner: BadgeCorner;
  /** Degrees, already clamped to 0–90. */
  angle: number;
  /** px from the anchor corner to the near edge, already ≥ 0. */
  distance: number;
  /** px thickness of the strip, > 0. */
  thickness: number;
  /** Viewport (or preview box) size in px. */
  width: number;
  height: number;
}

export interface DiagonalTextPlacement {
  /** Centre of the text box, in screen coordinates. */
  x: number;
  y: number;
  /** Length of the visible centre line (the text box width). */
  length: number;
  /** CSS rotation in degrees: positive is clockwise. */
  rotation: number;
}

export interface DiagonalLayout {
  /** Covered area in screen coordinates (convex polygon), empty when nothing is visible. */
  polygon: Point[];
  /** Text placement, or null when the centre line does not cross the viewport. */
  text: DiagonalTextPlacement | null;
}

const EPSILON = 1e-9;

/** Clips a convex polygon to the half-plane `f(p) >= 0` (Sutherland–Hodgman, one edge). */
function clipHalfPlane(polygon: Point[], f: (p: Point) => number): Point[] {
  const out: Point[] = [];
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i];
    const b = polygon[(i + 1) % polygon.length];
    const fa = f(a);
    const fb = f(b);
    if (fa >= -EPSILON) out.push(a);
    if ((fa > EPSILON && fb < -EPSILON) || (fa < -EPSILON && fb > EPSILON)) {
      const t = fa / (fa - fb);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return dedupe(out);
}

function dedupe(points: Point[]): Point[] {
  const out: Point[] = [];
  for (const p of points) {
    const prev = out[out.length - 1];
    if (!prev || Math.abs(prev[0] - p[0]) > 1e-6 || Math.abs(prev[1] - p[1]) > 1e-6) out.push(p);
  }
  if (out.length > 1) {
    const first = out[0];
    const last = out[out.length - 1];
    if (Math.abs(first[0] - last[0]) <= 1e-6 && Math.abs(first[1] - last[1]) <= 1e-6) out.pop();
  }
  return out;
}

/**
 * The covered area and text placement for one diagonal banner.
 *
 * Coordinates: `x` runs from the vertical edge at the anchor corner towards the centre, `y`
 * from the horizontal edge at the anchor corner towards the centre. A point is covered when
 * `d ≤ x·sin θ + y·cos θ ≤ d + h`.
 */
export function computeDiagonalLayout(input: DiagonalLayoutInput): DiagonalLayout {
  const { corner, distance: d, thickness: h, width: W, height: H } = input;
  const theta = (input.angle * Math.PI) / 180;
  const sin = Math.sin(theta);
  const cos = Math.cos(theta);
  const along = (p: Point) => p[0] * sin + p[1] * cos;

  // Corner-local polygon: viewport rectangle clipped by the two strip edges.
  const rect: Point[] = [
    [0, 0],
    [W, 0],
    [W, H],
    [0, H],
  ];
  let local = clipHalfPlane(rect, (p) => along(p) - d);
  local = local.length ? clipHalfPlane(local, (p) => d + h - along(p)) : [];
  if (local.length < 3) local = [];

  const right = corner.endsWith("right");
  const bottom = corner.startsWith("bottom");
  const toScreen = ([x, y]: Point): Point => [right ? W - x : x, bottom ? H - y : y];
  const polygon = local.map(toScreen);

  // Readable direction: CCW for top-left/bottom-right, CW for top-right/bottom-left.
  const clockwise = right !== bottom;
  const rotation = clockwise ? input.angle : -input.angle;

  const text = local.length ? centreLine(d + h / 2, sin, cos, W, H) : null;
  if (!text) return { polygon, text: null };
  const [cx, cy] = toScreen(text.mid);
  return { polygon, text: { x: cx, y: cy, length: text.length, rotation: rotation === 0 ? 0 : rotation } };
}

/** The part of the line `x·sin θ + y·cos θ = c` inside [0,W]×[0,H] (Liang–Barsky). */
function centreLine(c: number, sin: number, cos: number, W: number, H: number) {
  // Point on the line closest to the origin, and the direction along the line.
  const p0: Point = [c * sin, c * cos];
  const u: Point = [cos, -sin];
  let t0 = -Infinity;
  let t1 = Infinity;
  const bounds: Array<[number, number, number]> = [
    [p0[0], u[0], W],
    [p0[1], u[1], H],
  ];
  for (const [p, dir, max] of bounds) {
    if (Math.abs(dir) < EPSILON) {
      if (p < -EPSILON || p > max + EPSILON) return null;
      continue;
    }
    const a = (0 - p) / dir;
    const b = (max - p) / dir;
    t0 = Math.max(t0, Math.min(a, b));
    t1 = Math.min(t1, Math.max(a, b));
  }
  if (t1 - t0 <= EPSILON) return null;
  const tm = (t0 + t1) / 2;
  return { mid: [p0[0] + u[0] * tm, p0[1] + u[1] * tm] as Point, length: t1 - t0 };
}
