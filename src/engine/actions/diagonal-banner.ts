import type { BadgeCorner } from "../../schema/labeler-rules";
import { badgeCornerSchema } from "../../schema/labeler-rules";
import type { Action } from "../../schema/configuration";

/** Defaults of a diagonal banner (specs/04-action/diagonal-banner/spec.md §2). */
export const DIAGONAL_DEFAULTS = {
  corner: "top-right" as BadgeCorner,
  color: "#dc2626",
  textColor: "#ffffff",
  opacity: 1,
  textFont: "sans-serif",
  textSize: 14,
  height: 32,
  angle: 45,
  distanceFromCorner: 48,
} as const;

/** The settings of one diagonal banner after defaults and limits are applied. */
export interface DiagonalSettings {
  corner: BadgeCorner;
  /** Degrees, 0–90. */
  angle: number;
  /** px, ≥ 0. */
  distanceFromCorner: number;
  /** px, > 0. */
  height: number;
  /** px, > 0. */
  textSize: number;
}

/**
 * Parses a px length: `"32px"`, `"32"` or `32`. Returns null for other units, text or
 * non-finite numbers. The sign is kept, so callers decide how to handle negative values.
 */
export function parsePxLength(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "string") return null;
  const match = /^\s*(-?\d+(?:\.\d+)?|-?\.\d+)\s*(px)?\s*$/i.exec(value);
  return match ? Number(match[1]) : null;
}

function warn(message: string): void {
  console.warn(`[Labeler] Diagonal banner: ${message}`);
}

/** A positive px length, or the default with a warning. */
function positiveLength(value: unknown, fallback: number, field: string, log: boolean): number {
  if (value === undefined || value === null || value === "") return fallback;
  const parsed = parsePxLength(value);
  if (parsed === null || parsed <= 0) {
    if (log) warn(`${field} ${JSON.stringify(value)} is not a valid px length; using ${fallback}px.`);
    return fallback;
  }
  return parsed;
}

/**
 * Applies the value rules of spec §1.3 to a stored action. The action itself is never
 * changed: out-of-range values stay in the stored JSON and are limited only here.
 * `log` writes a console warning for each value that is not used as stored.
 */
export function resolveDiagonalSettings(action: Action, log = true): DiagonalSettings {
  const cornerParse = badgeCornerSchema.safeParse(action.corner);
  const corner = cornerParse.success ? cornerParse.data : DIAGONAL_DEFAULTS.corner;

  let angle: number = DIAGONAL_DEFAULTS.angle;
  if (typeof action.angle === "number" && Number.isFinite(action.angle)) {
    angle = Math.min(90, Math.max(0, action.angle));
    if (log && angle !== action.angle) warn(`angle ${action.angle} is outside 0–90; using ${angle}.`);
  }

  let distanceFromCorner: number = DIAGONAL_DEFAULTS.distanceFromCorner;
  if (action.distanceFromCorner !== undefined && action.distanceFromCorner !== "") {
    const parsed = parsePxLength(action.distanceFromCorner);
    if (parsed === null) {
      if (log) {
        warn(`distanceFromCorner ${JSON.stringify(action.distanceFromCorner)} is not a valid px length; using ${distanceFromCorner}px.`);
      }
    } else if (parsed < 0) {
      distanceFromCorner = 0;
      if (log) warn(`distanceFromCorner ${JSON.stringify(action.distanceFromCorner)} is negative; using 0px.`);
    } else {
      distanceFromCorner = parsed;
    }
  }

  return {
    corner,
    angle,
    distanceFromCorner,
    height: positiveLength(action.height, DIAGONAL_DEFAULTS.height, "height", log),
    textSize: positiveLength(action.textSize, DIAGONAL_DEFAULTS.textSize, "textSize", log),
  };
}
