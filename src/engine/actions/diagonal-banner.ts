import { ACTION_DEFAULTS, isBadgeCorner } from "../../schema/values";
import type { BadgeCorner } from "./resolved-indicator";

/** Defaults of a diagonal banner (specs/04-action/diagonal-banner/spec.md §2). */
export const DIAGONAL_DEFAULTS = ACTION_DEFAULTS["diagonal-banner"];

/** The settings of one diagonal banner after defaults and defensive runtime limits are applied. */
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

export interface DiagonalSettingsInput {
  corner?: unknown;
  angle?: unknown;
  distanceFromCorner?: unknown;
  height?: unknown;
  textSize?: unknown;
}

function warn(message: string): void {
  console.warn(`[Labeler] Diagonal banner: ${message}`);
}

/** A positive finite number, or the default with a warning. */
function positiveNumber(value: unknown, fallback: number, field: string, log: boolean): number {
  if (value === undefined || value === null) return fallback;
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    if (log) warn(`${field} ${JSON.stringify(value)} is not a valid positive px number; using ${fallback}px.`);
    return fallback;
  }
  return value;
}

/**
 * Applies defaults and defensive runtime clamping for a diagonal banner action.
 * Schema v1 bounds `angle` (0–90), `distanceFromCorner` (≥ 0), `height` (> 0), and
 * `textSize` (> 0) as numbers; runtime guards ensure hand-edited or partial values never crash.
 */
export function resolveDiagonalSettings(action: DiagonalSettingsInput, log = true): DiagonalSettings {
  const corner: BadgeCorner = isBadgeCorner(action.corner) ? action.corner : DIAGONAL_DEFAULTS.corner;

  let angle: number = DIAGONAL_DEFAULTS.angle;
  if (action.angle !== undefined && action.angle !== null) {
    if (typeof action.angle === "number" && Number.isFinite(action.angle)) {
      angle = Math.min(90, Math.max(0, action.angle));
      if (log && angle !== action.angle) warn(`angle ${action.angle} is outside 0–90; using ${angle}.`);
    } else if (log) {
      warn(`angle ${JSON.stringify(action.angle)} is not a valid number; using ${angle}.`);
    }
  }

  let distanceFromCorner: number = DIAGONAL_DEFAULTS.distanceFromCorner;
  if (action.distanceFromCorner !== undefined && action.distanceFromCorner !== null) {
    if (typeof action.distanceFromCorner !== "number" || !Number.isFinite(action.distanceFromCorner)) {
      if (log) {
        warn(
          `distanceFromCorner ${JSON.stringify(action.distanceFromCorner)} is not a valid px number; using ${distanceFromCorner}px.`
        );
      }
    } else if (action.distanceFromCorner < 0) {
      distanceFromCorner = 0;
      if (log) warn(`distanceFromCorner ${JSON.stringify(action.distanceFromCorner)} is negative; using 0px.`);
    } else {
      distanceFromCorner = action.distanceFromCorner;
    }
  }

  return {
    corner,
    angle,
    distanceFromCorner,
    height: positiveNumber(action.height, DIAGONAL_DEFAULTS.height, "height", log),
    textSize: positiveNumber(action.textSize, DIAGONAL_DEFAULTS.textSize, "textSize", log),
  };
}
