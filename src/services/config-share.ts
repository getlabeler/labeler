import type { Configuration } from "../schema/configuration";
import { CONFIGURATION_FILE_SCHEMA_URL, CONFIGURATION_FILE_VERSION, type ConfigurationFile } from "../schema/configuration-file";
import { getConfigurationStatuses } from "../engine/pipeline/configuration-status";
import { referencedKeys } from "../engine/pipeline/watched-keys";
import { getActionTypeLabel } from "../components/molecules/action-type-label";
import { triggerPattern } from "../components/organisms/trigger-pattern";
import { MAX_IMPORT_SIZE_BYTES, MAX_IMPORT_SIZE_LABEL } from "./config-transfer";
import { findItems, validateItems } from "./storage";

/**
 * Share one configuration and paste one back (specs/05-configuration/share-configuration/spec.md).
 * Pure: nothing here reads or writes storage or the clipboard.
 */

/** The share code prefix of format version 1 (spec §2.2). */
export const SHARE_CODE_PREFIX = "labeler1:";

export const SHARE_NOTICE =
  "The code is not secret. It holds the sites, key names and text of this configuration. It does not hold values read from pages.";

export const PASTE_ERRORS = {
  tooLarge: `The text exceeds the maximum size limit of ${MAX_IMPORT_SIZE_LABEL}.`,
  badCode: "This share code is not complete or not valid. Ask for it again, or ask for the JSON.",
  newerCode: "This share code is from a newer Labeler. Update Labeler, or ask for the JSON.",
  noConfiguration: "No configuration found. Paste a share code or the JSON of one configuration.",
  invalid: "The configuration is not valid.",
} as const;

/** The JSON error, worded as in the full import. */
const jsonError = (reason: string) => `The JSON is not valid: ${reason}`;

/** The error for more than one configuration (spec rule 10). */
export const manyConfigurationsError = (count: number) =>
  `This holds ${count} configurations. Use ⋮ → Import / Export… to import a file of many.`;

// ---------------------------------------------------------------------------
// Share
// ---------------------------------------------------------------------------

/** The envelope with exactly one configuration (spec rule 3). `now` sets `metadata.updatedAt`. */
export function buildShareFile(configuration: Configuration, now: Date = new Date()): ConfigurationFile {
  return {
    $schema: CONFIGURATION_FILE_SCHEMA_URL,
    version: CONFIGURATION_FILE_VERSION,
    metadata: { name: configuration.name, updatedAt: now.toISOString() },
    configurations: [configuration],
  };
}

/** The `Copy as JSON` and `Download .json` text: formatted, two-space indent, final newline. */
export function serializeShareJson(configuration: Configuration, now: Date = new Date()): string {
  return `${JSON.stringify(buildShareFile(configuration, now), null, 2)}\n`;
}

/** `labeler-<slug>.json` (spec rule 6). */
export function shareFileName(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/, "");
  return slug ? `labeler-${slug}.json` : "labeler-configuration.json";
}

/** The share code of one configuration (spec §2.2). */
export async function buildShareCode(configuration: Configuration, now: Date = new Date()): Promise<string> {
  return encodeShareCode(JSON.stringify(buildShareFile(configuration, now)));
}

/** `labeler1:` + base64url(deflate-raw(utf8(text))), without padding. */
export async function encodeShareCode(text: string): Promise<string> {
  const compressed = await pipeBytes(new TextEncoder().encode(text), new CompressionStream("deflate-raw"));
  return `${SHARE_CODE_PREFIX}${toBase64Url(compressed)}`;
}

export type DecodeResult = { ok: true; text: string } | { ok: false; error: string };

/**
 * Decodes a share code to its JSON text. Ignores whitespace in the code and accepts `=`
 * padding. Stops when the decoded text passes the import size limit, so a small code
 * cannot expand to a very large text.
 */
export async function decodeShareCode(code: string): Promise<DecodeResult> {
  const trimmed = code.trim();
  const prefix = /^labeler(\d+):/i.exec(trimmed);
  if (!prefix) return { ok: false, error: PASTE_ERRORS.badCode };
  if (prefix[0].toLowerCase() !== SHARE_CODE_PREFIX) return { ok: false, error: PASTE_ERRORS.newerCode };

  const payload = trimmed.slice(prefix[0].length).replace(/\s+/g, "");
  const bytes = fromBase64Url(payload);
  if (!bytes || bytes.length === 0) return { ok: false, error: PASTE_ERRORS.badCode };

  let decompressed: Uint8Array;
  try {
    decompressed = await pipeBytes(bytes, new DecompressionStream("deflate-raw"), MAX_IMPORT_SIZE_BYTES);
  } catch (err) {
    if (err instanceof SizeLimitError) return { ok: false, error: PASTE_ERRORS.tooLarge };
    return { ok: false, error: PASTE_ERRORS.badCode };
  }
  try {
    return { ok: true, text: new TextDecoder("utf-8", { fatal: true }).decode(decompressed) };
  } catch {
    return { ok: false, error: PASTE_ERRORS.badCode };
  }
}

class SizeLimitError extends Error {}

/** Runs `bytes` through a (de)compression stream. Throws SizeLimitError past `limit` output bytes. */
async function pipeBytes(
  bytes: Uint8Array,
  transform: CompressionStream | DecompressionStream,
  limit = Number.POSITIVE_INFINITY,
): Promise<Uint8Array> {
  const reader = new Blob([bytes as BlobPart]).stream().pipeThrough(transform).getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > limit) {
      await reader.cancel().catch(() => undefined);
      throw new SizeLimitError();
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Decodes base64url (padding optional). Returns null for characters outside the alphabet or a bad length. */
function fromBase64Url(text: string): Uint8Array | null {
  const unpadded = text.replace(/=+$/, "");
  if (!/^[A-Za-z0-9_-]*$/.test(unpadded) || unpadded.length % 4 === 1) return null;
  const base64 = unpadded.replace(/-/g, "+").replace(/_/g, "/");
  try {
    const binary = atob(base64 + "=".repeat((4 - (base64.length % 4)) % 4));
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Paste
// ---------------------------------------------------------------------------

export type SharedParseResult =
  | { ok: true; configuration: Configuration }
  | { ok: false; error: string; details: string[] };

const fail = (error: string, details: string[] = []): SharedParseResult => ({ ok: false, error, details });

const byteLength = (text: string) => (typeof Blob !== "undefined" ? new Blob([text]).size : text.length);

/** True for a share code of any version (`labeler<N>:`). */
const isShareCode = (text: string) => /^labeler\d+:/i.test(text.trim());

/**
 * An object that is one configuration on its own (spec rule 9): it has `id`, `name` and
 * `triggers`, or the legacy `rules` of a Label.
 */
function isSingleConfigurationObject(raw: unknown): boolean {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return false;
  return "id" in raw && "name" in raw && ("triggers" in raw || "rules" in raw);
}

/** The raw items of pasted JSON: an import form, or one configuration object. Null when there are none. */
function sharedItems(raw: unknown): unknown[] | null {
  const items = findItems(raw);
  if (items) return items;
  return isSingleConfigurationObject(raw) ? [raw] : null;
}

/** An item of a configuration list: an object with an `id` and a `name` (`triggers` is optional). */
function isConfigurationLike(item: unknown): boolean {
  return !!item && typeof item === "object" && !Array.isArray(item) && "id" in item && "name" in item;
}

/**
 * Parses pasted text (spec rules 9 and 10): a share code, or JSON in any form the full
 * import accepts, or one configuration object. It is valid only with exactly one
 * configuration that passes the schema.
 */
export async function parseSharedConfiguration(text: string): Promise<SharedParseResult> {
  if (text.trim() === "") return fail(PASTE_ERRORS.noConfiguration);
  if (byteLength(text) > MAX_IMPORT_SIZE_BYTES) return fail(PASTE_ERRORS.tooLarge);

  let json = text;
  if (isShareCode(text)) {
    const decoded = await decodeShareCode(text);
    if (!decoded.ok) return fail(decoded.error);
    json = decoded.text;
  }

  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch (err) {
    return fail(jsonError(err instanceof Error ? err.message : String(err)));
  }

  const items = sharedItems(raw);
  if (!items || items.length === 0) return fail(PASTE_ERRORS.noConfiguration);
  if (items.length > 1) return fail(manyConfigurationsError(items.length));

  const { configs, rejected } = validateItems(items);
  if (rejected.length > 0) return fail(PASTE_ERRORS.invalid, rejected.map((r) => r.error));
  return { ok: true, configuration: configs[0] };
}

/**
 * Paste anywhere (spec rule 7): true when the pasted text is a `labeler1:` share code, or
 * JSON that holds a configuration. Other text is ignored.
 */
export function looksLikeSharedConfiguration(text: string): boolean {
  const trimmed = text.trim();
  if (trimmed.toLowerCase().startsWith(SHARE_CODE_PREFIX)) return true;
  if (!trimmed.startsWith("{") && !trimmed.startsWith("[")) return false;
  if (byteLength(trimmed) > MAX_IMPORT_SIZE_BYTES) return false;
  try {
    const items = sharedItems(JSON.parse(trimmed));
    return items !== null && items.some(isConfigurationLike);
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Review
// ---------------------------------------------------------------------------

export interface SharedReview {
  name: string;
  /** Every trigger pattern. */
  triggers: string[];
  /** Cookie and web storage reads, as `<source>: <key>` (with the JSON path). */
  reads: string[];
  /** The action type label of each action, in order. */
  actions: string[];
  /** `On this tab` text. */
  tab: string;
  /** The same-id note, or null when no stored configuration has the id. */
  sameId: string | null;
  /** True when the configuration reads cookies or web storage. */
  readsPageData: boolean;
  /** The default of `Enable it now` (spec rule 12). */
  enableByDefault: boolean;
}

const PAGE_DATA_SOURCES: Record<string, string> = {
  cookie: "cookie",
  localstorage: "localStorage",
  sessionstorage: "sessionStorage",
};

/**
 * The page data reads of a configuration, as `<source>: <key>` (spec rule 11): its cookie
 * and web storage extractions (with the JSON path), then every other key that the engine
 * reads (legacy rules, legacy banner content), from `referencedKeys`.
 */
export function pageDataReads(configuration: Configuration): string[] {
  const reads: string[] = [];
  const seen = new Set<string>();
  for (const extraction of configuration.extractions ?? []) {
    const e = extraction as { type?: string; source?: string; key?: string; paramKey?: string; jsonPath?: string };
    const source = PAGE_DATA_SOURCES[String(e.type || e.source || "").toLowerCase()];
    if (!source) continue;
    const key = e.key || e.paramKey || "";
    seen.add(`${source}: ${key}`);
    reads.push(`${source}: ${key}${e.jsonPath ? ` (${e.jsonPath})` : ""}`);
  }
  const keys = referencedKeys(configuration);
  for (const source of ["cookie", "localStorage", "sessionStorage"] as const) {
    for (const key of keys[source]) {
      const read = `${source}: ${key}`;
      if (!seen.has(read)) {
        seen.add(read);
        reads.push(read);
      }
    }
  }
  return reads;
}

/** A configuration id that no stored configuration has, for the `On this tab` evaluation. */
function unusedId(stored: readonly Configuration[]): string {
  const ids = new Set(stored.map((c) => c.id));
  let id = "\u0000pasted";
  while (ids.has(id)) id += "_";
  return id;
}

/**
 * The review of a pasted configuration (spec rule 11). `stored` is the valid stored
 * configurations in evaluation order; `url` is the current tab, or null.
 */
export function reviewSharedConfiguration(
  configuration: Configuration,
  stored: readonly Configuration[],
  url: string | null,
): SharedReview {
  const reads = pageDataReads(configuration);

  // The configuration as added at the end, enabled: does it apply on this tab?
  const candidate = { ...withoutLegacyEnabled(configuration), id: unusedId(stored), isActive: true } as Configuration;
  const statuses = getConfigurationStatuses([...stored, candidate], url);
  const last = statuses[statuses.length - 1];
  const tab =
    last.status === "applied"
      ? "Would apply here"
      : last.status === "shadowed" && last.shadowedBy
        ? `Matches, but #${last.shadowedBy.position} "${last.shadowedBy.name}" applies first`
        : "Does not match this tab";

  const sameIndex = stored.findIndex((c) => c.id === configuration.id);
  const sameId =
    sameIndex >= 0
      ? `You already have this configuration as #${sameIndex + 1} "${stored[sameIndex].name}". The shared one is added as a separate configuration.`
      : null;

  return {
    name: configuration.name,
    triggers: (configuration.triggers ?? []).map(triggerPattern).filter(Boolean),
    reads,
    actions: (configuration.actions ?? []).map(getActionTypeLabel),
    tab,
    sameId,
    readsPageData: reads.length > 0,
    enableByDefault: isEnabled(configuration) && reads.length === 0,
  };
}

/** True unless `isActive` or the legacy `enabled` is false (the engine reads both). */
function isEnabled(configuration: Configuration): boolean {
  return configuration.isActive !== false && configuration.enabled !== false;
}

/** The configuration without the legacy `enabled` flag, so `isActive` alone decides. */
export function withoutLegacyEnabled(configuration: Configuration): Configuration {
  const copy = { ...configuration };
  delete copy.enabled;
  return copy;
}

/** `Added "<name>" as #N`, with ` (disabled)` when it was added disabled (spec rule 14). */
export function pasteSuccessMessage(name: string, position: number, isActive: boolean): string {
  return `Added "${name}" as #${position}${isActive ? "" : " (disabled)"}`;
}
