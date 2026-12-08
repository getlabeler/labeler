import type { Extraction, Transformation, Trigger } from "../../schema/configuration";
import type { PageEvaluationContext } from "../context/page-context";
import { executeExtractions } from "../extractions";
import { executeTransformations } from "../transforms";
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

export interface TabContextResponseMessage {
  type: "labeler/tab-context-response";
  requestId: number;
  state: "ready" | "no-match" | "unavailable";
  url?: string;
  variables?: TabContextVariable[];
  reason?: string;
}

const bare = (name: string) => (name.startsWith("$") ? name.slice(1) : name);

function extractionMissingReason(ext: Extraction): string {
  const anyExt = ext as unknown as {
    key?: string;
    paramKey?: string;
    sourceVariable?: string;
    type?: string;
    metaAttribute?: string;
  };
  // The engine reads `type` before `source`, case-insensitive; the reason must use the same kind.
  switch (String(ext.type || ext.source || "").toLowerCase()) {
    case "localstorage":
      return `No localStorage key "${anyExt.key}".`;
    case "sessionstorage":
      return `No sessionStorage key "${anyExt.key}".`;
    case "cookie":
      return `No cookie "${anyExt.key}".`;
    case "meta":
      return `No <meta ${anyExt.metaAttribute === "property" ? "property" : "name"}="${anyExt.key}"> with content in the page head.`;
    case "query":
    case "query_parameter":
      return `The URL has no query parameter "${anyExt.paramKey || anyExt.key}".`;
    case "domain":
      return `The domain has no subdomain "${anyExt.sourceVariable}".`;
    case "path":
      return "The URL path did not match.";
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
      const anyExt = ext as unknown as { targetVariable?: string; variable?: string };
      const raw = anyExt.targetVariable ?? anyExt.variable;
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
    const finalValues = executeTransformations(transformations, {
      ...(ctx.variables ?? {}),
      ...extractedValues,
    });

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
        const sourceName = bare(transform.sourceVariable);
        const sourceVal = finalValues[sourceName];
        if (sourceVal === undefined) {
          reason = `Input variable $${sourceName} is missing.`;
        } else {
          reason = `Step ${transform.id} (${transform.operation}) cleared the value.`;
        }
      } else {
        const ext = nameToExtraction.get(name);
        if (ext) {
          reason = extractionMissingReason(ext);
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
