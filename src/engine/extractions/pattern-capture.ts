import type { CaptureGroup, RegexCapture } from "../../schema/configuration";
import { compilePattern, type PatternMatch } from "../regex";

export const EXTRACTION_LOG_PREFIX = "[Labeler] extraction:";

/**
 * Selects a captured value from a regex match per specs/02-extract/spec.md rule 7:
 * 1. `typeof group === "string"`: selects that named group (own-property lookup).
 * 2. `typeof group === "number"`: `0` selects the whole match, `N >= 1` selects group `N`.
 *    Non-integer or negative indices yield `undefined`.
 * 3. `group === undefined`: group 1 when the pattern has groups, else the whole match.
 *
 * Returns `undefined` when the requested group does not exist or did not take part in the match.
 * Preserves `""` when the selected group participated and matched an empty string.
 */
export function selectCapture(match: PatternMatch, group?: CaptureGroup): string | undefined {
  if (typeof group === "string") {
    if (group.length === 0) return undefined;
    return Object.prototype.hasOwnProperty.call(match.named, group) ? match.named[group] : undefined;
  }
  if (typeof group === "number") {
    if (!Number.isInteger(group) || group < 0) return undefined;
    if (group === 0) return match.match;
    return match.groups[group - 1];
  }
  if (group !== undefined) {
    return undefined;
  }
  return match.groups.length > 0 ? match.groups[0] : match.match;
}

/**
 * Applies an optional `capture: { pattern, group? }` to an extracted value.
 * - Returns `undefined` if `value` is `undefined`.
 * - Returns `value` unchanged if `capture` or `capture.pattern` is absent/empty.
 * - Logs rejected patterns (without logging `value`) and returns `undefined`. Never throws.
 */
export function applyPatternCapture(
  value: string | undefined,
  capture: RegexCapture | undefined,
  targetVar: string
): string | undefined {
  if (value === undefined) return undefined;
  if (!capture || !capture.pattern) return value;

  const result = compilePattern(capture.pattern);
  if (!result.ok) {
    console.warn(`${EXTRACTION_LOG_PREFIX} rejected pattern for "${targetVar}":`, capture.pattern, result.reason);
    return undefined;
  }
  const match = result.matcher.exec(value);
  if (!match) return undefined;
  return selectCapture(match, capture.group);
}
