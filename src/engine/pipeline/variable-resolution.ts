import type { Configuration } from "../../schema/configuration";
import type { PageEvaluationContext } from "../context/page-context";
import { executeExtractions } from "../extractions";
import { executeTransformations } from "../transforms";

/** Resolved variables: a string, or undefined when the value is missing (never ""). */
export type ResolvedVariables = Record<string, string | undefined>;

/**
 * Stores every variable under its bare name (no `$` prefix), so transformation steps,
 * predicates and templates use one form of each name. Extraction targets may still be
 * written as `$NAME` in older configurations.
 */
function withBareNames(variables: ResolvedVariables): ResolvedVariables {
  const out: ResolvedVariables = {};
  for (const [name, value] of Object.entries(variables)) {
    out[name.startsWith("$") ? name.slice(1) : name] = value;
  }
  return out;
}

/**
 * The single variable-resolution entry point: Extract, then Transform. Every
 * indicator path (banners, borders, badges, tab titles; content script and
 * background worker) gets its variables from here. Pure: no chrome.* and no DOM.
 * Missing values stay undefined.
 */
export function resolveVariables(
  config: Configuration,
  ctx: PageEvaluationContext
): ResolvedVariables {
  const extracted =
    config.extractions && config.extractions.length > 0
      ? executeExtractions(config.extractions, ctx)
      : {};
  const variables = withBareNames({ ...(ctx.variables ?? {}), ...extracted });
  return executeTransformations(config.transformations, variables);
}

/** Returns the context with the configuration's resolved variables added. */
export function withResolvedVariables(
  config: Configuration,
  ctx: PageEvaluationContext
): PageEvaluationContext {
  return { ...ctx, variables: resolveVariables(config, ctx) };
}
