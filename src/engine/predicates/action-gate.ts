import type { Configuration } from "../../schema/configuration";
import { evaluatePredicateAst, parsePredicate, undeclaredVariables, type Variables } from "./predicate";

const LOG_PREFIX = "[Labeler] predicate:";
const warned = new Set<string>();

function warnOnce(key: string, message: string): void {
  if (warned.has(key)) return;
  if (warned.size > 200) warned.clear();
  warned.add(key);
  console.warn(`${LOG_PREFIX} ${message}`);
}

const bare = (name: string) => (name.startsWith("$") ? name.slice(1) : name);

/**
 * The variables a configuration declares: the target of every extraction and every
 * transformation step (specs/04-action/predicates/spec.md rule 7). Names are bare.
 */
export function declaredVariables(config: Pick<Configuration, "extractions" | "transformations">): Set<string> {
  const names = new Set<string>();
  for (const ext of config.extractions ?? []) {
    const name = (ext as { targetVariable?: string; variable?: string }).targetVariable ?? (ext as { variable?: string }).variable;
    if (name) names.add(bare(name));
  }
  for (const step of config.transformations ?? []) {
    names.add(bare(step.targetVariable || step.sourceVariable));
  }
  return names;
}

/**
 * Decides whether an action runs. No predicate, or an empty one, always runs.
 * A syntax error or an undeclared variable makes the predicate false; it is logged
 * and never throws. A declared variable that holds undefined is a normal value.
 */
export function actionPredicatePasses(
  predicate: unknown,
  config: Pick<Configuration, "extractions" | "transformations" | "name">,
  variables: Variables | undefined
): boolean {
  if (predicate === undefined || predicate === null) return true;
  if (typeof predicate !== "string") {
    warnOnce(`type:${config.name}:${typeof predicate}`, `predicate in "${config.name}" is not a string (${typeof predicate})`);
    return false;
  }
  if (predicate.trim() === "") return true;
  try {
    const parsed = parsePredicate(predicate);
    if (!parsed.ok) {
      warnOnce(`syntax:${predicate}`, `syntax error in "${predicate}" at ${parsed.position}: ${parsed.error}`);
      return false;
    }
    const undeclared = undeclaredVariables(parsed, declaredVariables(config));
    if (undeclared.length > 0) {
      warnOnce(
        `undeclared:${config.name}:${predicate}`,
        `"${predicate}" in "${config.name}" uses undeclared variable(s) ${undeclared.map((n) => "$" + n).join(", ")}`
      );
      return false;
    }
    return evaluatePredicateAst(parsed.ast, variables ?? {});
  } catch (err) {
    warnOnce(`error:${predicate}`, `failed to evaluate "${predicate}": ${String(err)}`);
    return false;
  }
}
