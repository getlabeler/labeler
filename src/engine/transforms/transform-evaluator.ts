import type { Transformation, TransformationOperation } from "../../schema/configuration";

const LOG_PREFIX = "[Labeler] transform:";

/** Variables during evaluation: a string, or undefined when the value is missing (never ""). */
export type Variables = Record<string, string | undefined>;

type StringOperation = (input: string, step: Transformation) => string;

/** Splits a string into user-perceived characters (Unicode extended grapheme clusters). */
export function graphemes(input: string): string[] {
  if (typeof Intl !== "undefined" && typeof Intl.Segmenter === "function") {
    return Array.from(new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(input), (s) => s.segment);
  }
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

/** Reads a variable by its bare name; a `$`-prefixed key is accepted for older data. */
function readVariable(vars: Variables, name: string): string | undefined {
  if (Object.prototype.hasOwnProperty.call(vars, name)) return vars[name];
  return vars[`$${name}`];
}

/**
 * Runs the transformation steps top to bottom (specs/03-transform/spec.md §1).
 * - Each step reads `sourceVariable` and writes `targetVariable`, or `sourceVariable`
 *   in place when there is no target. The write replaces any earlier value.
 * - An undefined (or never produced) input gives undefined. An input of "" is a
 *   normal value. A step that throws gives undefined and is logged.
 * - An operation that this build does not implement yet leaves the variables unchanged.
 * Never throws; the input object is not changed.
 */
export function executeTransformations(
  steps: readonly Transformation[] | undefined,
  variables: Variables
): Variables {
  const vars: Variables = { ...variables };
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
