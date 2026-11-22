import type { Extraction } from "../../schema/configuration";
import type { PageEvaluationContext } from "../context/page-context";
import { extractDomainVariable, type DomainExtractionConfig } from "./domain-extractor";

/**
 * Executes a list of extractions against the page context and returns
 * a dictionary of extracted variable names to their values.
 * Variables are optional: undefined if not found and no defaultValue is provided.
 */
export function executeExtractions(
  extractions: Extraction[],
  ctx: PageEvaluationContext
): Record<string, string | undefined> {
  const variables: Record<string, string | undefined> = {};

  for (const ext of extractions) {
    const targetVar = ext.targetVariable || ext.variable;
    if (!targetVar) continue;

    const extType = (ext.type || ext.source || "").toLowerCase();

    if (extType === "domain") {
      const inputUrl = ctx.href || ctx.hostname || "";
      const val = extractDomainVariable(inputUrl, ext as DomainExtractionConfig);
      variables[targetVar] = val;
    } else if (extType === "path") {
      variables[targetVar] = ctx.pathname || ext.defaultValue || undefined;
    } else if (extType === "query" || extType === "query_parameter") {
      const genericExt = ext as { paramKey?: string; key?: string };
      const key = genericExt.paramKey || genericExt.key || "";
      const search = new URLSearchParams(ctx.search);
      if (search.has(key)) {
        variables[targetVar] = search.get(key) ?? "";
      } else {
        variables[targetVar] = ext.defaultValue !== undefined ? ext.defaultValue : undefined;
      }
    } else {
      // Fallback: assign defaultValue if specified, otherwise undefined
      if (ext.defaultValue !== undefined) {
        variables[targetVar] = ext.defaultValue;
      }
    }
  }

  return variables;
}
