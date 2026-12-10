import type { Extraction } from "../../schema/configuration";
import { extractValue, type MetaAttribute, type PageEvaluationContext } from "../context/page-context";
import { extractDomainVariable, type DomainExtractionConfig } from "./domain-extractor";
import { applyPatternCapture, EXTRACTION_LOG_PREFIX, type PatternCaptureConfig } from "./pattern-capture";

type GenericExtraction = Extraction &
  PatternCaptureConfig & {
    key?: string;
    paramKey?: string;
    jsonPath?: string;
    metaAttribute?: string;
  };

const LOG_PREFIX = EXTRACTION_LOG_PREFIX;

/** Percent-decodes a value; falls back to the raw value when the encoding is malformed. */
function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/**
 * Resolves a dot/bracket JSON path (e.g. `user.roles[0]`) inside a serialized
 * JSON string. Returns undefined (and logs) on malformed JSON, and undefined
 * when the path does not resolve to a primitive.
 */
function resolveJsonPath(raw: string, jsonPath: string, targetVar: string): string | undefined {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch (err) {
    console.warn(`${LOG_PREFIX} value for "${targetVar}" is not valid JSON`, err);
    return undefined;
  }
  const segments = jsonPath.replace(/\[(\d+)\]/g, ".$1").split(".").filter(Boolean);
  let cur: unknown = data;
  for (const seg of segments) {
    if (cur === null || typeof cur !== "object") return undefined;
    cur = (cur as Record<string, unknown>)[seg];
  }
  if (typeof cur === "string") return cur;
  if (typeof cur === "number" || typeof cur === "boolean") return String(cur);
  return undefined;
}

/**
 * The attribute a meta extraction matches on. Anything other than "property" means the
 * default "name", so a stored value from a newer version never throws here.
 */
export function metaAttributeOf(ext: { metaAttribute?: unknown }): MetaAttribute {
  return ext.metaAttribute === "property" ? "property" : "name";
}

/** Reads a URL component per specs/02-extract/url (path and hash are decoded). */
function readUrlComponent(key: string, ctx: PageEvaluationContext): string | undefined {
  let url: URL | undefined;
  try {
    if (ctx.href) url = new URL(ctx.href);
  } catch {
    url = undefined;
  }
  switch (key) {
    case "hostname":
      return url?.hostname || ctx.hostname || undefined;
    case "pathname": {
      const p = url?.pathname || ctx.pathname;
      return p ? safeDecode(p) : undefined;
    }
    case "port":
      return url?.port || undefined;
    case "hash":
      return url?.hash ? safeDecode(url.hash) : undefined;
    case "href":
      return url?.href || ctx.href || undefined;
    default:
      return undefined;
  }
}

/**
 * Executes a list of extractions against the page context and returns
 * a dictionary of extracted variable names to their values.
 * Variables are optional: undefined if not found and no defaultValue is provided.
 * Never throws: bad patterns, malformed JSON and unknown types are logged.
 */
export function executeExtractions(
  extractions: Extraction[],
  ctx: PageEvaluationContext
): Record<string, string | undefined> {
  const variables: Record<string, string | undefined> = {};

  for (const ext of extractions) {
    const targetVar = ext.targetVariable || ext.variable;
    if (!targetVar) continue;

    try {
      const value = extractOne(ext as GenericExtraction, targetVar, ctx);
      variables[targetVar] = value ?? ext.defaultValue;
    } catch (err) {
      console.warn(`${LOG_PREFIX} failed to evaluate "${targetVar}"`, err);
      variables[targetVar] = ext.defaultValue;
    }
  }

  return variables;
}

/** Returns the extracted value, or undefined when the target is missing. */
function extractOne(
  ext: GenericExtraction,
  targetVar: string,
  ctx: PageEvaluationContext
): string | undefined {
  const extType = (ext.type || ext.source || "").toLowerCase();

  switch (extType) {
    case "domain": {
      const inputUrl = ctx.href || ctx.hostname || "";
      return extractDomainVariable(inputUrl, ext as DomainExtractionConfig);
    }
    case "path":
      return ctx.pathname ? safeDecode(ctx.pathname) : undefined;
    case "query":
    case "query_parameter": {
      const key = ext.paramKey || ext.key || "";
      const search = new URLSearchParams(ctx.search);
      return search.has(key) ? (search.get(key) ?? "") : undefined;
    }
    case "cookie":
    case "localstorage":
    case "sessionstorage": {
      if (!ext.key) {
        console.warn(`${LOG_PREFIX} "${targetVar}" (${extType}) is missing required "key"`);
        return undefined;
      }
      const source = extType === "cookie" ? "cookie" : extType === "localstorage" ? "localStorage" : "sessionStorage";
      const raw = extractValue(source, ext.key, ctx);
      if (raw === null || raw === undefined) return undefined;
      const decoded = source === "cookie" ? safeDecode(raw) : raw;
      const resolved = ext.jsonPath ? resolveJsonPath(decoded, ext.jsonPath, targetVar) : decoded;
      return applyPatternCapture(resolved, ext, targetVar);
    }
    case "meta": {
      // specs/02-extract/meta-tag: the raw `content`, no decoding, no JSON path.
      if (!ext.key) {
        console.warn(`${LOG_PREFIX} "${targetVar}" (meta) is missing required "key"`);
        return undefined;
      }
      const raw = metaAttributeOf(ext) === "property" ? ctx.data?.metaProperty(ext.key) : ctx.data?.metaName(ext.key);
      if (raw === null || raw === undefined) return undefined;
      return applyPatternCapture(raw, ext, targetVar);
    }
    case "url": {
      // Regex capture targets href by default; plain component reads default to hostname.
      const key = ext.key || (ext.pattern ? "href" : "hostname");
      return applyPatternCapture(readUrlComponent(key, ctx), ext, targetVar);
    }
    default:
      console.warn(`${LOG_PREFIX} unknown extraction type "${extType}" for "${targetVar}"`);
      return undefined;
  }
}
