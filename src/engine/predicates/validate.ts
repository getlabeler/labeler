import { parsePredicate, undeclaredVariables } from "./predicate";

export type PredicateProblem =
  | { kind: "syntax"; message: string; position: number }
  | { kind: "undeclared"; message: string; names: string[] };

/**
 * Checks a predicate for the editor with the same parser as the engine
 * (specs/04-action/predicates/spec.md rule 7). An empty predicate is valid: the
 * action is unconditional. Returns null when the predicate is valid.
 */
export function validatePredicate(
  source: string | null | undefined,
  declared: ReadonlySet<string>
): PredicateProblem | null {
  if (typeof source !== "string" || source.trim() === "") return null;
  const parsed = parsePredicate(source);
  if (!parsed.ok) {
    return {
      kind: "syntax",
      position: parsed.position,
      message: `Syntax error at character ${parsed.position + 1}: ${parsed.error}`,
    };
  }
  const names = undeclaredVariables(parsed, declared);
  if (names.length > 0) {
    const list = names.map((n) => `$${n}`).join(", ");
    return {
      kind: "undeclared",
      names,
      message: `Undeclared variable${names.length > 1 ? "s" : ""}: ${list}. Add an extraction or a transformation step that creates ${names.length > 1 ? "them" : "it"}.`,
    };
  }
  return null;
}
