import type { Configuration } from "../../schema/configuration";
import type { PageEvaluationContext } from "../context/page-context";
import { executeExtractions } from "../extractions";

/** Resolved variables: a string, or undefined when the value is missing (never ""). */
export type ResolvedVariables = Record<string, string | undefined>;

/**
 * Stage 3 (Transform) hook. It returns the variables unchanged: a configuration with
 * no transformations must not change any value. Later work puts transformations here.
 */
function applyTransforms(
  _config: Configuration,
  variables: ResolvedVariables
): ResolvedVariables {
  return variables;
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
  return applyTransforms(config, { ...(ctx.variables ?? {}), ...extracted });
}

/** Returns the context with the configuration's resolved variables added. */
export function withResolvedVariables(
  config: Configuration,
  ctx: PageEvaluationContext
): PageEvaluationContext {
  return { ...ctx, variables: resolveVariables(config, ctx) };
}
