import type { Extraction, Transformation, Trigger } from "../../schema/configuration";
import { EXTRACTION_DEFAULTS } from "../../schema/values";
import type { PageEvaluationContext } from "../context/page-context";
import { executeExtractions } from "../extractions";
import { traceTransformations } from "../transforms";
import { evaluateTrigger } from "../triggers/trigger-evaluator";

export interface TabContextDraft {
  triggers?: Trigger[];
  extractions?: Extraction[];
  transformations?: Transformation[];
}

export interface TabContextRequestMessage {
  type: "labeler/tab-context-request";
  requestId: number;
  draft: TabContextDraft;
}

export type TabContextState = "loading" | "ready" | "no-match" | "unavailable";

export interface TabContextVariable {
  name: string;
  state: "value" | "empty" | "missing";
  value?: string;
  reason?: string;
}

/** The value a transformation step receives as its input (spec rule 3). */
export interface TabContextStepInput {
  id: string;
  input: "value" | "empty" | "missing";
  value?: string;
}

export interface TabContextResponseMessage {
  type: "labeler/tab-context-response";
  requestId: number;
  state: "ready" | "no-match" | "unavailable";
  url?: string;
  variables?: TabContextVariable[];
  steps?: TabContextStepInput[];
  reason?: string;
}

const bare = (name: string) => (name.startsWith("$") ? name.slice(1) : name);

function extractionMissingReason(ext: Extraction, ctx: PageEvaluationContext): string {
  switch (ext.type) {
    case "local-storage":
      return `No localStorage key "${ext.key}".`;
    case "session-storage":
      return `No sessionStorage key "${ext.key}".`;
    case "cookie":
      return `No cookie "${ext.key}".`;
    case "meta": {
      const attr = ext.attribute === "property" ? "property" : EXTRACTION_DEFAULTS.metaAttribute;
      return `No <meta ${attr}="${ext.key}"> with content in the page head.`;
    }
    case "title":
      // The reader caches the title for this request, so this is not a second page read.
      return ext.capture && ctx.data?.title() ? "The pattern does not match the page title." : "The page has no title.";
    case "query":
      return `The URL has no query parameter "${ext.key}".`;
    case "domain":
      return `The domain has no ${ext.part}.`;
    case "subdomain":
      return `The domain has no subdomain at index ${ext.index ?? EXTRACTION_DEFAULTS.subdomainIndex}.`;
    case "url":
      return `The URL has no ${ext.part}.`;
    default:
      return "Value is missing.";
  }
}

/**
 * Pure evaluator for Tab Context requests (specs/06-user-interface/tab-context/spec.md).
 * Never throws. Checks trigger match gate before reading cookies or storage.
 */
export function evaluateTabContext(
  draft: TabContextDraft,
  ctx: PageEvaluationContext,
  requestId: number
): TabContextResponseMessage {
  try {
    const triggers = draft.triggers ?? [];
    if (triggers.length === 0) {
      return {
        type: "labeler/tab-context-response",
        requestId,
        state: "no-match",
        url: ctx.href,
      };
    }

    const matches = triggers.some((t) => evaluateTrigger(t, ctx));
    if (!matches) {
      return {
        type: "labeler/tab-context-response",
        requestId,
        state: "no-match",
        url: ctx.href,
      };
    }

    const extractions = draft.extractions ?? [];
    const transformations = draft.transformations ?? [];

    // Declared variables in order of declaration without duplicates
    const declaredNames: string[] = [];
    const nameToExtraction = new Map<string, Extraction>();
    const nameToTransform = new Map<string, Transformation>();

    for (const ext of extractions) {
      const raw = ext.targetVariable;
      if (raw) {
        const name = bare(raw);
        if (!declaredNames.includes(name)) declaredNames.push(name);
        nameToExtraction.set(name, ext);
      }
    }

    for (const step of transformations) {
      const raw = step.targetVariable || step.sourceVariable;
      if (raw) {
        const name = bare(raw);
        if (!declaredNames.includes(name)) declaredNames.push(name);
        nameToTransform.set(name, step);
      }
    }

    const extractedValues = extractions.length > 0 ? executeExtractions(extractions, ctx) : {};
    const { variables: finalValues, trace } = traceTransformations(transformations, {
      ...(ctx.variables ?? {}),
      ...extractedValues,
    });
    const steps: TabContextStepInput[] = trace.map(({ id, input }) =>
      input === undefined
        ? { id, input: "missing" }
        : input === ""
          ? { id, input: "empty" }
          : { id, input: "value", value: input }
    );

    const variables: TabContextVariable[] = declaredNames.map((name) => {
      const val = finalValues[name];
      if (typeof val === "string" && val.length > 0) {
        return { name, state: "value", value: val };
      }
      if (val === "") {
        return { name, state: "empty" };
      }

      // Compute reason for missing value
      let reason = "Value is missing.";
      const transform = nameToTransform.get(name);
      if (transform) {
        if (transform.operation === "coalesce") {
          reason = "All fallback variables are missing.";
        } else {
          const sourceName = bare(transform.sourceVariable);
          const sourceVal = finalValues[sourceName];
          if (sourceVal === undefined) {
            reason = `Input variable $${sourceName} is missing.`;
          } else {
            reason = `Step ${transform.id} (${transform.operation}) cleared the value.`;
          }
        }
      } else {
        const ext = nameToExtraction.get(name);
        if (ext) {
          reason = extractionMissingReason(ext, ctx);
        }
      }

      return {
        name,
        state: "missing",
        reason,
      };
    });

    return {
      type: "labeler/tab-context-response",
      requestId,
      state: "ready",
      url: ctx.href,
      variables,
      steps,
    };
  } catch {
    return {
      type: "labeler/tab-context-response",
      requestId,
      state: "unavailable",
      reason: "Labeler could not read the values on this page.",
    };
  }
}
