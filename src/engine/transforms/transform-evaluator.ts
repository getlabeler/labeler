import type { Transformation, TransformationOperation } from "../../schema/configuration";

const LOG_PREFIX = "[Labeler] transform:";

/** Variables during evaluation: a string, or undefined when the value is missing (never ""). */
export type Variables = Record<string, string | undefined>;

type StringOperation = (input: string, step: Transformation) => string;

const segmenter =
  typeof Intl !== "undefined" && typeof Intl.Segmenter === "function"
    ? new Intl.Segmenter(undefined, { granularity: "grapheme" })
    : undefined;

/** Splits a string into user-perceived characters (Unicode extended grapheme clusters). */
export function graphemes(input: string): string[] {
  if (segmenter) return Array.from(segmenter.segment(input), (s) => s.segment);
  return Array.from(input);
}

/**
 * The implemented operations (specs/03-transform/string-transforms/spec.md).
 * `toUpperCase`/`toLowerCase` use the Unicode default case mappings and do not depend
 * on the user's locale. `trim` removes all Unicode whitespace, including U+00A0.
 */
const OPERATIONS: Partial<Record<TransformationOperation, StringOperation>> = {
  "to-upper": (s) => s.toUpperCase(),
  "to-lower": (s) => s.toLowerCase(),
  capitalize: (s) => {
    const [first = "", ...rest] = graphemes(s);
    return first.toUpperCase() + rest.join("").toLowerCase();
  },
  trim: (s) => s.trim(),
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

/**
 * Runs the transformation steps top to bottom (specs/03-transform/spec.md §1).
 * - Each step reads `sourceVariable` and writes `targetVariable`, or `sourceVariable`
 *   in place when there is no target. The write replaces any earlier value.
 * - An undefined (or never produced) input gives undefined. An input of "" is a
 *   normal value. A step that throws gives undefined and is logged.
 * - An operation that this build does not implement yet leaves the variables unchanged.
 * Never throws; the input object is not changed. The result stores bare names only.
 */
export function executeTransformations(
  steps: readonly Transformation[] | undefined,
  variables: Variables
): Variables {
  const vars = withBareNames(variables);
  if (!steps || steps.length === 0) return vars;

  for (const step of steps) {
    const operation = OPERATIONS[step.operation];
    if (!operation) {
      if (!warnedUnsupported.has(step.operation)) {
        warnedUnsupported.add(step.operation);
        console.warn(`${LOG_PREFIX} operation "${step.operation}" is not supported yet; step "${step.id}" is skipped`);
      }
      continue;
    }

    const target = step.targetVariable || step.sourceVariable;
    const input = readVariable(vars, step.sourceVariable);
    if (input === undefined) {
      vars[target] = undefined;
      continue;
    }
    try {
      vars[target] = operation(input, step);
    } catch (err) {
      console.warn(`${LOG_PREFIX} step "${step.id}" (${step.operation}) failed`, err);
      vars[target] = undefined;
    }
  }
  return vars;
}
