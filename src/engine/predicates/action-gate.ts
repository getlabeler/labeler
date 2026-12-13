import type { Configuration } from "../../schema/configuration";
import { type Variables } from "./predicate";
import { computeActionOutcome } from "./outcome";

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
export function declaredVariables(config: {
  extractions?: ReadonlyArray<{ targetVariable?: string }>;
  transformations?: ReadonlyArray<{ sourceVariable: string; targetVariable?: string }>;
}): Set<string> {
  const names = new Set<string>();
  for (const ext of config.extractions ?? []) {
    if (ext.targetVariable) names.add(bare(ext.targetVariable));
  }
  for (const step of config.transformations ?? []) {
    const output = step.targetVariable || step.sourceVariable;
    if (output) names.add(bare(output));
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
    const res = computeActionOutcome({ enabled: true, predicate }, config, variables);
    if (res.outcome === "skipped-invalid") {
      if (res.problem?.kind === "undeclared") {
        warnOnce(
          `undeclared:${config.name}:${predicate}`,
          `"${predicate}" in "${config.name}" uses undeclared variable(s) ${res.problem.names.map((n) => "$" + n).join(", ")}`
        );
      } else if (res.problem?.kind === "syntax") {
        warnOnce(
          `syntax:${predicate}`,
          `syntax error in "${predicate}" at ${res.problem.position}: ${res.problem.message}`
        );
      }
      return false;
    }
    return res.outcome === "shown";
  } catch (err) {
    warnOnce(`error:${predicate}`, `failed to evaluate "${predicate}": ${String(err)}`);
    return false;
  }
}
