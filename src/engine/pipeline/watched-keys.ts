import type { BannerContent, Label } from "../../schema/labeler-rules";
import type { Configuration } from "../../schema/configuration";
import type { PageDataKind, PageEvaluationContext } from "../context/page-context";
import { metaAttributeOf } from "../extractions/extraction-evaluator";
import { findWinningConfiguration, isConfigurationDisabled, isLegacyLabel } from "./pipeline-evaluator";

/** Cookie, localStorage, sessionStorage and meta keys (specs/02-extract/spec.md rule 6). */
export type ReferencedKeys = Record<PageDataKind, Set<string>>;

export const emptyReferencedKeys = (): ReferencedKeys => ({
  cookie: new Set(),
  localStorage: new Set(),
  sessionStorage: new Set(),
  metaName: new Set(),
  metaProperty: new Set(),
});

/** True when no key of any kind is referenced. */
export function hasNoKeys(keys: ReferencedKeys): boolean {
  return Object.values(keys).every((set) => set.size === 0);
}

/** Maps an extraction type or a legacy data source to a page data kind (case-insensitive). */
function pageDataKind(raw: unknown): PageDataKind | null {
  switch (String(raw ?? "").toLowerCase()) {
    case "cookie":
      return "cookie";
    case "localstorage":
      return "localStorage";
    case "sessionstorage":
      return "sessionStorage";
    default:
      return null;
  }
}

/** The page data kind that an extraction reads, including meta extractions. */
function extractionDataKind(e: { type?: string; source?: string; metaAttribute?: string }): PageDataKind | null {
  const raw = e.type || e.source;
  if (String(raw ?? "").toLowerCase() === "meta") {
    return metaAttributeOf(e) === "property" ? "metaProperty" : "metaName";
  }
  return pageDataKind(raw);
}

/** Banner reads use the exact source spelling (extractValue is case-sensitive). */
function exactDataKind(raw: string): PageDataKind | null {
  return raw === "cookie" || raw === "localStorage" || raw === "sessionStorage" ? raw : null;
}

const TEMPLATE_TOKEN = /\{\{\s*([$a-zA-Z0-9_.-]+)\s*\}\}/g;

function addDottedPath(keys: ReferencedKeys, path: string): void {
  const [source, ...rest] = path.split(".");
  const kind = exactDataKind(source);
  const key = rest.join(".");
  if (kind && key) keys[kind].add(key);
}

function addBannerContent(keys: ReferencedKeys, content: BannerContent | undefined): void {
  if (!content) return;
  if (content.type === "accessor") addDottedPath(keys, content.path);
  if (content.type === "template") {
    for (const m of content.template.matchAll(TEMPLATE_TOKEN)) addDottedPath(keys, m[1]);
  }
}

/** True when the configuration's legacy `rules` decide whether it matches. */
function matchesByRules(config: Configuration | Label): boolean {
  const c = config as Partial<Configuration>;
  if (!Array.isArray(c.rules) || c.rules.length === 0) return false;
  if (isLegacyLabel(config)) return true;
  return !(c.triggers && c.triggers.length > 0);
}

function addRuleKeys(keys: ReferencedKeys, config: Configuration | Label): void {
  if (!matchesByRules(config)) return;
  for (const rule of (config as Label).rules ?? []) {
    const kind = pageDataKind(rule.dataSource);
    if (kind && rule.accessor) keys[kind].add(rule.accessor);
  }
}

/**
 * The cookie and storage keys that one configuration reads when it runs: extraction
 * keys, legacy `accessor` banner content, legacy template tokens and legacy rule keys.
 */
export function referencedKeys(config: Configuration | Label, into: ReferencedKeys = emptyReferencedKeys()): ReferencedKeys {
  for (const ext of (config as Configuration).extractions ?? []) {
    const e = ext as { type?: string; source?: string; key?: string; metaAttribute?: string };
    const kind = extractionDataKind(e);
    const key = typeof e.key === "string" ? e.key : "";
    if (kind && key) into[kind].add(key);
  }
  for (const banner of (config as Label).uiLabels?.banners ?? []) addBannerContent(into, banner.content);
  addRuleKeys(into, config);
  return into;
}

/**
 * The watched keys for live values (specs/02-extract/live-values/spec.md §1.2): the keys
 * that the applied configuration references, plus the legacy rule keys of each enabled
 * configuration that is matched by its rules (a change there can change the winner).
 */
export function watchedKeys(
  configs: readonly (Configuration | Label)[],
  ctx: PageEvaluationContext
): ReferencedKeys {
  const keys = emptyReferencedKeys();
  for (const config of configs) {
    if (!isConfigurationDisabled(config)) addRuleKeys(keys, config);
  }
  const winner = findWinningConfiguration(configs, ctx);
  if (winner) referencedKeys(winner, keys);
  return keys;
}
