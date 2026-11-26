import { parsePredicate, undeclaredVariables, type ErrorSpan } from "./predicate";

export type PredicateProblem =
  | { kind: "syntax"; message: string; position: number; span: ErrorSpan }
  | { kind: "undeclared"; message: string; names: string[]; spans: ErrorSpan[] };

/**
 * Checks a predicate for the editor with the same parser as the engine
 * (specs/04-action/predicates/spec.md rules 7-8). An empty predicate is valid: the
 * action is unconditional. Returns null when the predicate is valid.
 */
export function validatePredicate(
  source: string | null | undefined,
  declared: ReadonlySet<string> | readonly string[]
): PredicateProblem | null {
  if (typeof source !== "string" || source.trim() === "") return null;
  const declaredSet = declared instanceof Set ? declared : new Set(declared);
  const parsed = parsePredicate(source);
  if (!parsed.ok) {
    return {
      kind: "syntax",
      position: parsed.position,
      span: { start: parsed.start, end: parsed.end },
      message: parsed.error,
    };
  }
  const names = undeclaredVariables(parsed, declaredSet);
  if (names.length > 0) {
    const undeclaredSet = new Set(names);
    const spans: ErrorSpan[] = parsed.variableOccurrences
      .filter((occ) => undeclaredSet.has(occ.name))
      .map((occ) => ({ start: occ.start, end: occ.end }));
    const list = names.map((n) => `$${n}`).join(", ");
    const message =
      names.length === 1
        ? `${list} is not declared. Add an extraction for it, or edit the condition.`
        : `${list} are not declared. Add extractions for them, or edit the condition.`;
    return {
      kind: "undeclared",
      names,
      spans,
      message,
    };
  }
  return null;
}
