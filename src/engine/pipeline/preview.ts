import type { Extraction, Transformation } from "../../schema/configuration";
import { executeExtractions } from "../extractions";
import { traceTransformations, type StepTrace } from "../transforms";
import { urlContextFromUrl } from "./pipeline-evaluator";
import { recordPageData } from "../context/page-context";

/** Extraction types that read only the URL, so the side panel can preview them. */
const URL_EXTRACTION_TYPES = new Set(["domain", "path", "query", "query_parameter", "url"]);

export interface PreviewInput {
  name: string;
  value: string | undefined;
  /** Why the value is undefined in the preview, when it is not simply missing on the page. */
  reason?: string;
}

export type PreviewResult =
  | { ok: true; inputs: PreviewInput[]; steps: StepTrace[] }
  | { ok: false; error: string };

const bare = (name: string) => (name.startsWith("$") ? name.slice(1) : name);

/**
 * The live transformation debugger (specs/03-transform/spec.md §1.7): runs the URL-based
 * extractions on `url`, then the steps with the pipeline's own step code, and reports each
 * step's result. Cookie and storage extractions are never read here (the side panel has
 * its own cookies and storage): they count as undefined with a reason. Pure; never throws.
 */
export function previewTransformations(
  extractions: readonly Extraction[],
  steps: readonly Transformation[],
  url: string | null | undefined
): PreviewResult {
  const ctx = url ? urlContextFromUrl(url.trim()) : null;
  if (!ctx) return { ok: false, error: "Enter an http or https URL to preview." };
  try {
    // A context with an empty reader, so nothing outside the URL is read.
    const urlCtx = { ...ctx, data: recordPageData() };
    // Run the extractions one by one in their declared order, as the pipeline does, so a
    // later extraction of the same name wins. Each name appears once in `inputs`.
    const byName = new Map<string, PreviewInput>();
    for (const ext of extractions) {
      const raw = ext.targetVariable || (ext as { variable?: string }).variable;
      if (!raw) continue;
      const name = bare(raw);
      const type = String(ext.type || (ext as { source?: string }).source || "").toLowerCase();
      byName.delete(name);
      if (URL_EXTRACTION_TYPES.has(type)) {
        const extracted = executeExtractions([ext], urlCtx);
        byName.set(name, { name, value: extracted[raw] });
      } else {
        byName.set(name, { name, value: undefined, reason: `Not available in preview (${type || "unknown"})` });
      }
    }
    const inputs = [...byName.values()];
    const variables = Object.fromEntries(inputs.map((i) => [i.name, i.value]));
    const { trace } = traceTransformations(steps, variables);
    return { ok: true, inputs, steps: trace };
  } catch (err) {
    return { ok: false, error: `The preview failed: ${String(err)}` };
  }
}
