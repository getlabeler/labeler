import type { Extraction } from "../../schema/configuration";
import { EXTRACTION_DEFAULTS, type MetaAttribute, type UrlPart } from "../../schema/values";
import { extractValue, type PageEvaluationContext } from "../context/page-context";
import { extractDomainPart, extractSubdomain, stripIpv6Brackets } from "./domain-extractor";
import { applyPatternCapture, EXTRACTION_LOG_PREFIX } from "./pattern-capture";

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
export function metaAttributeOf(ext: { attribute?: unknown }): MetaAttribute {
  return ext.attribute === "property" ? "property" : EXTRACTION_DEFAULTS.metaAttribute;
}

/** Reads a URL component per specs/02-extract/url (pathname and hash are decoded). */
function readUrlComponent(part: UrlPart, ctx: PageEvaluationContext): string | undefined {
  let url: URL | undefined;
  try {
    if (ctx.href) url = new URL(ctx.href);
  } catch {
    url = undefined;
  }
  switch (part) {
    case "hostname": {
      const host = url?.hostname || ctx.hostname;
      return host ? stripIpv6Brackets(host) : undefined;
    }
    case "pathname": {
      const p = url?.pathname || ctx.pathname;
      return p ? safeDecode(p) : undefined;
    }
    case "port":
      return url?.port || ctx.port || undefined;
    case "hash":
      return url?.hash ? safeDecode(url.hash) : undefined;
    case "href":
      return url?.href || ctx.href || undefined;
    default:
      return undefined;
  }
}

/**
 * Executes a list of v1 extractions against the page context and returns
 * a dictionary of extracted variable names to their values.
 * Variables are optional: undefined if not found and no defaultValue is provided.
 * `capture` runs uniformly across every extraction type before `defaultValue` fallback.
 * Never throws: bad patterns, malformed JSON and unknown types are logged.
 */
export function executeExtractions(
  extractions: Extraction[],
  ctx: PageEvaluationContext
): Record<string, string | undefined> {
  const variables: Record<string, string | undefined> = {};

  for (const ext of extractions) {
    const targetVar = ext.targetVariable;
    if (!targetVar) continue;

    try {
      const raw = extractRaw(ext, targetVar, ctx);
      const captured = applyPatternCapture(raw, ext.capture, targetVar);
      variables[targetVar] = captured ?? ext.defaultValue;
    } catch (err) {
      console.warn(`${LOG_PREFIX} failed to evaluate "${targetVar}"`, err);
      variables[targetVar] = ext.defaultValue;
    }
  }

  return variables;
}

/** Returns the raw extracted value (after decoding/jsonPath, before capture/defaultValue). */
function extractRaw(
  ext: Extraction,
  targetVar: string,
  ctx: PageEvaluationContext
): string | undefined {
  switch (ext.type) {
    case "domain": {
      const inputUrl = ctx.href || ctx.hostname || "";
      return extractDomainPart(inputUrl, { part: ext.part });
    }
    case "subdomain": {
      const inputUrl = ctx.href || ctx.hostname || "";
      return extractSubdomain(inputUrl, { index: ext.index });
    }
    case "url":
      return readUrlComponent(ext.part, ctx);
    case "query": {
      if (!ext.key) {
        console.warn(`${LOG_PREFIX} "${targetVar}" (query) is missing required "key"`);
        return undefined;
      }
      const search = new URLSearchParams(ctx.search);
      return search.has(ext.key) ? (search.get(ext.key) ?? "") : undefined;
    }
    case "cookie":
    case "local-storage":
    case "session-storage": {
      if (!ext.key) {
        console.warn(`${LOG_PREFIX} "${targetVar}" (${ext.type}) is missing required "key"`);
        return undefined;
      }
      const source =
        ext.type === "cookie"
          ? "cookie"
          : ext.type === "local-storage"
            ? "localStorage"
            : "sessionStorage";
      const raw = extractValue(source, ext.key, ctx);
      if (raw === null || raw === undefined) return undefined;
      const decoded = ext.type === "cookie" ? safeDecode(raw) : raw;
      return ext.jsonPath ? resolveJsonPath(decoded, ext.jsonPath, targetVar) : decoded;
    }
    case "meta": {
      if (!ext.key) {
        console.warn(`${LOG_PREFIX} "${targetVar}" (meta) is missing required "key"`);
        return undefined;
      }
      const raw =
        metaAttributeOf(ext) === "property"
          ? ctx.data?.metaProperty(ext.key)
          : ctx.data?.metaName(ext.key);
      if (raw === null || raw === undefined) return undefined;
      return ext.jsonPath ? resolveJsonPath(raw, ext.jsonPath, targetVar) : raw;
    }
    case "title":
      // The page's own title, never Labeler's tab label (specs/02-extract/title/spec.md).
      return ctx.data?.title() ?? undefined;
    default:
      console.warn(
        `${LOG_PREFIX} unknown extraction type "${String((ext as { type?: unknown }).type)}" for "${targetVar}"`
      );
      return undefined;
  }
}
