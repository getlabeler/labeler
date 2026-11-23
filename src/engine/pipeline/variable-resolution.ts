import type { Configuration } from "../../schema/configuration";
import type { PageEvaluationContext } from "../context/page-context";
import { executeExtractions } from "../extractions";
import { executeTransformations } from "../transforms";

/** Resolved variables: a string, or undefined when the value is missing (never ""). */
export type ResolvedVariables = Record<string, string | undefined>;

/**
 * The single variable-resolution entry point: Extract, then Transform. Every
 * indicator path (banners, borders, badges, tab titles; content script and
 * background worker) gets its variables from here. Pure: no chrome.* and no DOM.
 * Missing values stay undefined. Every name is stored bare (no `$` prefix), so steps,
 * predicates and templates use one form of each name; extraction targets may still be
 * written as `$NAME` in older configurations.
 */
export function resolveVariables(
  config: Configuration,
  ctx: PageEvaluationContext
): ResolvedVariables {
  const extracted =
    config.extractions && config.extractions.length > 0
      ? executeExtractions(config.extractions, ctx)
      : {};
  return executeTransformations(config.transformations, { ...(ctx.variables ?? {}), ...extracted });
}

/** Returns the context with the configuration's resolved variables added. */
export function withResolvedVariables(
  config: Configuration,
  ctx: PageEvaluationContext
): PageEvaluationContext {
  return { ...ctx, variables: resolveVariables(config, ctx) };
}
