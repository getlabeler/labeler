import type { Transformation, TransformationOperation } from "../../schema/configuration";
import { TRANSFORMATION_DEFAULTS } from "../../schema/values";
import { compilePattern } from "../regex";

const LOG_PREFIX = "[Labeler] transform:";

/** Variables during evaluation: a string, or undefined when the value is missing (never ""). */
export type Variables = Record<string, string | undefined>;

type StringOperation = (input: string, step: Transformation) => string;

/** An operation failure with a reason that the editor can show (debugger, spec §1.7). */
export class StepError extends Error {}
type StepOf<O extends TransformationOperation> = Extract<Transformation, { operation: O }>;

const segmenter =
  typeof Intl !== "undefined" && typeof Intl.Segmenter === "function"
    ? new Intl.Segmenter(undefined, { granularity: "grapheme" })
    : undefined;

/** Splits a string into user-perceived characters (Unicode extended grapheme clusters). */
export function graphemes(input: string): string[] {
  if (segmenter) return Array.from(segmenter.segment(input), (s) => s.segment);
  return Array.from(input);
}

/** split-take (specs/03-transform/split-substring/spec.md): keep N segments, joined again. */
function splitTake(input: string, step: StepOf<"split-take">): string {
  const delimiter = step.delimiter || TRANSFORMATION_DEFAULTS.splitTake.delimiter;
  const count = step.count ?? TRANSFORMATION_DEFAULTS.splitTake.count;
  const side = step.side ?? TRANSFORMATION_DEFAULTS.splitTake.side;
  const parts = input.split(delimiter);
  if (parts.length === 1) return input;
  const kept = side === "right" ? parts.slice(-count) : parts.slice(0, count);
  return kept.join(delimiter);
}

/** slice: grapheme indexes; negative values count from the end; never fails. */
function sliceGraphemes(input: string, step: StepOf<"slice">): string {
  return graphemes(input).slice(step.start ?? TRANSFORMATION_DEFAULTS.slice.start, step.end).join("");
}

/** truncate: keep at most `length` graphemes, then add the suffix (not counted in length). */
function truncate(input: string, step: StepOf<"truncate">): string {
  const length = step.length ?? TRANSFORMATION_DEFAULTS.truncate.length;
  const chars = graphemes(input);
  if (chars.length <= length) return input;
  return chars.slice(0, length).join("") + (step.suffix ?? TRANSFORMATION_DEFAULTS.truncate.suffix);
}

/**
 * url-decode (specs/03-transform/decoding/spec.md): percent-decoding. `+` stays `+`
 * unless plusAsSpace is true; `%2B` always gives `+`. An invalid escape throws, so the
 * step output is cleared.
 */
function urlDecode(input: string, step: StepOf<"url-decode">): string {
  const plusAsSpace = step.plusAsSpace ?? TRANSFORMATION_DEFAULTS.urlDecode.plusAsSpace;
  try {
    return decodeURIComponent(plusAsSpace ? input.replace(/\+/g, " ") : input);
  } catch {
    throw new StepError("Invalid URL encoding");
  }
}

const BASE64_RE = /^[A-Za-z0-9+/_-]*={0,2}$/;
const utf8 = new TextDecoder("utf-8", { fatal: true });

/**
 * base64-decode: accepts the standard (+ /) and URL-safe (- _) alphabets, the URL-safe one
 * being what JWTs use. Padding is optional, but must be correct when present. The bytes
 * are read as UTF-8. Whitespace, other characters, a wrong length or invalid UTF-8 throw,
 * so the step output is cleared.
 */
function base64Decode(input: string): string {
  if (!BASE64_RE.test(input)) throw new StepError("Invalid Base64: unexpected character or whitespace");
  const body = input.replace(/=+$/, "");
  const padding = input.length - body.length;
  if (padding > 0 && input.length % 4 !== 0) throw new StepError("Invalid Base64: wrong padding");
  if (body.length % 4 === 1) throw new StepError("Invalid Base64: impossible length");
  const standard = body.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(standard + "=".repeat((4 - (standard.length % 4)) % 4));
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  try {
    return utf8.decode(bytes);
  } catch {
    throw new StepError("Invalid Base64: the bytes are not UTF-8 text");
  }
}

/**
 * regex-replace (specs/03-transform/find-replace/spec.md): runs on the linear-time engine.
 * Default flags are "g"; a provided value replaces them. A pattern that does not compile,
 * or uses an unsupported feature or flag, throws here, so the step output is cleared.
 */
function regexReplace(input: string, step: StepOf<"regex-replace">): string {
  // Compile first, so an invalid flag clears the value even with an empty pattern.
  const flags = step.flags ?? TRANSFORMATION_DEFAULTS.regexReplace.flags;
  const compiled = compilePattern(step.pattern ?? "", flags);
  if (!compiled.ok) throw new StepError(`Invalid regular expression: ${compiled.reason}`);
  if (!step.pattern) return input;
  const replacement = step.replacement ?? TRANSFORMATION_DEFAULTS.regexReplace.replacement;
  const out = compiled.matcher.replace(input, replacement, compiled.matcher.global);
  if (out === undefined) throw new StepError("The regular expression failed to run");
  return out;
}

/**
 * lookup (specs/03-transform/lookup-table/spec.md): keys match case-insensitively unless
 * caseSensitive is true; the first key in map order wins. No match gives `default`, or
 * the input when there is no default. Only own keys of `map` are read.
 */
function lookup(input: string, step: StepOf<"lookup">): string {
  const map = step.map ?? {};
  const caseSensitive = step.caseSensitive ?? TRANSFORMATION_DEFAULTS.lookup.caseSensitive;
  const keys = Object.keys(map);
  const index = findLookupKey(keys, input, caseSensitive);
  return index >= 0 ? map[keys[index]] : (step.default ?? input);
}

/**
 * The index of the key that a lookup uses for `input` (lookup spec rule 2): the first key
 * in order that is equal, case-insensitively unless `caseSensitive`. No trimming. -1 when
 * none matches. The editor uses the same rule for "Add current value".
 */
export function findLookupKey(keys: readonly string[], input: string, caseSensitive: boolean): number {
  if (caseSensitive) return keys.indexOf(input);
  const wanted = input.toLowerCase();
  return keys.findIndex((key) => key.toLowerCase() === wanted);
}

/**
 * The single-input string operations (specs/03-transform/). `toUpperCase`/`toLowerCase` use
 * the Unicode default case mappings and do not depend on the user's locale. `trim`
 * removes all Unicode whitespace, including U+00A0. Literal replace operations insert
 * the replacement as written: `$&` and `$1` have no special meaning.
 */
const OPERATIONS: Partial<Record<TransformationOperation, StringOperation>> = {
  "to-upper": (s) => s.toUpperCase(),
  "to-lower": (s) => s.toLowerCase(),
  capitalize: (s) => {
    const [first = "", ...rest] = graphemes(s);
    return first.toUpperCase() + rest.join("").toLowerCase();
  },
  trim: (s) => s.trim(),
  "split-take": (s, step) => splitTake(s, step as StepOf<"split-take">),
  slice: (s, step) => sliceGraphemes(s, step as StepOf<"slice">),
  truncate: (s, step) => truncate(s, step as StepOf<"truncate">),
  replace: (s, step) => {
    const { search, replacement = TRANSFORMATION_DEFAULTS.replace.replacement } = step as StepOf<"replace">;
    return typeof search !== "string" || search === "" ? s : s.replace(search, () => replacement);
  },
  "replace-all": (s, step) => {
    const { search, replacement = TRANSFORMATION_DEFAULTS.replace.replacement } = step as StepOf<"replace-all">;
    return typeof search !== "string" || search === "" ? s : s.split(search).join(replacement);
  },
  "regex-replace": (s, step) => regexReplace(s, step as StepOf<"regex-replace">),
  "url-decode": (s, step) => urlDecode(s, step as StepOf<"url-decode">),
  "base64-decode": (s) => base64Decode(s),
  lookup: (s, step) => lookup(s, step as StepOf<"lookup">),
};

const warnedUnsupported = new Set<string>();

/**
 * Copies the variables with every name stored bare (no `$` prefix), so a step that
 * changes a value in place never leaves an old `$NAME` copy behind.
 */
export function withBareNames(variables: Variables): Variables {
  const out: Variables = {};
  for (const [name, value] of Object.entries(variables)) {
    out[name.startsWith("$") ? name.slice(1) : name] = value;
  }
  return out;
}

/** Reads an own property only, so names such as `toString` never read Object.prototype. */
export function readVariable(vars: Variables, name: string): string | undefined {
  return Object.prototype.hasOwnProperty.call(vars, name) ? vars[name] : undefined;
}

/** What one step did: its output variable, the new value and, when cleared, why. */
export interface StepTrace {
  id: string;
  /** The variable the step wrote (its target, or its source in place). */
  target: string;
  /** The value written. Undefined when the step cleared the value or was skipped. */
  value: string | undefined;
  /** Why the value is undefined, for the editor's debugger. */
  reason?: string;
  /** True when the step did not run (operation not supported); the variables are unchanged. */
  skipped?: boolean;
  /** The value of the source variable before the step ran. Undefined when it was missing. */
  input?: string;
}

/** Runs one step on `vars` (changed in place) and reports what it did. Never throws. */
function runStep(step: Transformation, vars: Variables): StepTrace {
  const target = step.targetVariable || step.sourceVariable;
  // What the step receives. A draft step without a source receives nothing (never vars[""]).
  const received = step.sourceVariable ? readVariable(vars, step.sourceVariable) : undefined;
  const withInput = (trace: StepTrace): StepTrace => (received === undefined ? trace : { ...trace, input: received });

  // coalesce (specs/03-transform/fallbacks/spec.md): checks [sourceVariable, ...others] in order,
  // handling undefined sourceVariable without short-circuiting.
  if (step.operation === "coalesce") {
    const skipEmpty = step.skipEmpty ?? TRANSFORMATION_DEFAULTS.coalesce.skipEmpty;
    const candidates = [step.sourceVariable, ...(step.others ?? [])];
    let value: string | undefined;
    for (const candidate of candidates) {
      const candidateValue = readVariable(vars, candidate);
      if (candidateValue !== undefined && (!skipEmpty || candidateValue !== "")) {
        value = candidateValue;
        break;
      }
    }
    vars[target] = value;
    return withInput(
      value === undefined
        ? {
            id: step.id,
            target,
            value: undefined,
            reason: skipEmpty ? "All candidate variables undefined or empty" : "All candidate variables undefined",
          }
        : { id: step.id, target, value }
    );
  }

  const operation = OPERATIONS[step.operation];
  if (!operation) {
    if (!warnedUnsupported.has(step.operation)) {
      warnedUnsupported.add(step.operation);
      console.warn(`${LOG_PREFIX} operation "${step.operation}" is not supported; step "${step.id}" is skipped`);
    }
    return { id: step.id, target, value: readVariable(vars, target), skipped: true, reason: "Operation not supported" };
  }

  const input = received;
  if (input === undefined) {
    // A lookup with a default gives the default for a missing input (lookup spec rule 4).
    const value = step.operation === "lookup" ? step.default : undefined;
    vars[target] = value;
    return value === undefined
      ? { id: step.id, target, value, reason: "Input variable undefined" }
      : { id: step.id, target, value };
  }
  try {
    const value = operation(input, step);
    vars[target] = value;
    return withInput({ id: step.id, target, value });
  } catch (err) {
    console.warn(`${LOG_PREFIX} step "${step.id}" (${step.operation}) failed`, err);
    vars[target] = undefined;
    const reason = err instanceof StepError ? err.message : "The operation failed";
    return withInput({ id: step.id, target, value: undefined, reason });
  }
}

/**
 * Runs the transformation steps top to bottom (specs/03-transform/spec.md §1).
 * - Each step reads `sourceVariable` and writes `targetVariable`, or `sourceVariable`
 *   in place when there is no target. The write replaces any earlier value.
 * - An undefined (or never produced) input gives undefined, except `lookup` with a
 *   default (which gives the default) and `coalesce` (which checks `others` in order).
 *   An input of "" is a normal value. A step that throws gives undefined and is logged.
 * - An unknown operation leaves the variables unchanged.
 * Never throws; the input object is not changed. The result stores bare names only.
 */
export function executeTransformations(
  steps: readonly Transformation[] | undefined,
  variables: Variables
): Variables {
  return traceTransformations(steps, variables).variables;
}

/**
 * The same as executeTransformations, and also reports each step's result. The editor's
 * live debugger uses this, so the preview runs exactly the pipeline's code.
 */
export function traceTransformations(
  steps: readonly Transformation[] | undefined,
  variables: Variables
): { variables: Variables; trace: StepTrace[] } {
  const vars = withBareNames(variables);
  const trace: StepTrace[] = [];
  for (const step of steps ?? []) trace.push(runStep(step, vars));
  return { variables: vars, trace };
}
