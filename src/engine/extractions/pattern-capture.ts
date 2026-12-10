import { compilePattern, type PatternMatch } from "../regex";

export const EXTRACTION_LOG_PREFIX = "[Labeler] extraction:";

/** Capture-group selector fields shared by all pattern-bearing extractions. */
export interface CaptureSelector {
  /** Positional capture group: `0` = whole match, `1+` = numbered capture group. */
  captureIndex?: number;
  /** Named capture group (`(?<name>...)` or `(?P<name>...)`). Takes precedence over `captureIndex`. */
  captureName?: string;
}

/** Pattern and capture selection configuration shared by all pattern-bearing extractions. */
export interface PatternCaptureConfig extends CaptureSelector {
  /** Optional RE2 regular expression applied to the extracted value. */
  pattern?: string;
}

/**
 * Selects a captured value from a regex match per specs/02-extract/spec.md rule 7:
 * 1. `captureName` (if non-empty) selects that named group (using an own-property lookup).
 * 2. Otherwise `captureIndex` (if defined): `0` selects the whole match, `N >= 1` selects group `N`.
 *    Non-integer or negative indices yield `undefined`.
 * 3. Otherwise (neither set): group 1 when the pattern has groups, else the whole match.
 *
 * Returns `undefined` when the requested group does not exist or did not take part in the match.
 * Preserves `""` when the selected group participated and matched an empty string.
 */
export function selectCapture(match: PatternMatch, selector: CaptureSelector = {}): string | undefined {
  const { captureName, captureIndex } = selector;
  if (captureName !== undefined) {
    if (typeof captureName !== "string" || captureName.length === 0) {
      return undefined;
    }
    return Object.prototype.hasOwnProperty.call(match.named, captureName) ? match.named[captureName] : undefined;
  }
  if (captureIndex !== undefined) {
    if (typeof captureIndex !== "number" || !Number.isInteger(captureIndex) || captureIndex < 0) {
      return undefined;
    }
    if (captureIndex === 0) return match.match;
    return match.groups[captureIndex - 1];
  }
  return match.groups.length > 0 ? match.groups[0] : match.match;
}

/**
 * Applies an optional regex `pattern` and capture selector to an extracted value.
 * - Returns `undefined` if `value` is `undefined`.
 * - Returns `value` unchanged if `config.pattern` is absent or empty.
 * - Logs rejected patterns (without logging `value`) and returns `undefined`. Never throws.
 */
export function applyPatternCapture(
  value: string | undefined,
  config: PatternCaptureConfig,
  targetVar: string
): string | undefined {
  if (value === undefined) return undefined;
  if (!config.pattern) return value;

  const result = compilePattern(config.pattern);
  if (!result.ok) {
    console.warn(`${EXTRACTION_LOG_PREFIX} rejected pattern for "${targetVar}":`, config.pattern, result.reason);
    return undefined;
  }
  const match = result.matcher.exec(value);
  if (!match) return undefined;
  return selectCapture(match, config);
}
