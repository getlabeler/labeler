import type { Configuration } from "../schema/configuration";
import {
  CONFIGURATION_FILE_SCHEMA_URL,
  CONFIGURATION_FILE_TITLE,
  CONFIGURATION_FILE_VERSION,
  type ConfigurationFile,
} from "../schema/configuration-file";
import { findItems, validateItems } from "./storage";

/**
 * Pure export and import logic (specs/05-configuration/import-export/spec.md).
 * Nothing here reads or writes storage: the side panel passes the stored
 * configurations in and writes the parsed result out.
 */

/** Builds the export envelope. `now` sets `metadata.updatedAt`. */
export function buildConfigurationFile(configurations: Configuration[], now: Date = new Date()): ConfigurationFile {
  return {
    $schema: CONFIGURATION_FILE_SCHEMA_URL,
    version: CONFIGURATION_FILE_VERSION,
    metadata: { name: CONFIGURATION_FILE_TITLE, updatedAt: now.toISOString() },
    configurations,
  };
}

/** The export file text: the envelope as formatted JSON with a final newline. */
export function serializeConfigurationFile(configurations: Configuration[], now: Date = new Date()): string {
  return `${JSON.stringify(buildConfigurationFile(configurations, now), null, 2)}\n`;
}

export const MAX_IMPORT_SIZE_BYTES = 1024 * 1024; // 1 MB
export const MAX_IMPORT_SIZE_LABEL = "1 MB";

export type ImportParseResult =
  | { ok: true; configurations: Configuration[] }
  | { ok: false; error: string; details: string[] };

const fail = (error: string, details: string[] = []): ImportParseResult => ({ ok: false, error, details });

/**
 * Parses and validates import text. All or nothing: bad JSON, no configuration
 * array, any invalid item or a duplicate id fails the whole import.
 * Accepts a bare array, a `configurations` key or a legacy `labels` key.
 */
export function parseConfigurationImport(text: string): ImportParseResult {
  if (text.trim() === "") return fail("Paste JSON or choose a file to import.");

  const byteLength = typeof Blob !== "undefined" ? new Blob([text]).size : text.length;
  if (byteLength > MAX_IMPORT_SIZE_BYTES) {
    return fail(`The import exceeds the maximum size limit of ${MAX_IMPORT_SIZE_LABEL}.`);
  }

  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    return fail(`The JSON is not valid: ${reason}`);
  }

  const items = findItems(raw);
  if (!items) {
    return fail('No configuration list found. Use a JSON array, or an object with a "configurations" key.');
  }

  const { configs, rejected } = validateItems(items);
  if (rejected.length > 0) {
    return fail(
      `${countLabel(rejected.length, "item")} ${rejected.length === 1 ? "is" : "are"} not valid. Nothing was imported.`,
      rejected.map((r) => `Item ${r.index + 1}${r.id !== undefined ? ` ("${r.id}")` : ""}: ${r.error}`)
    );
  }

  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const config of configs) {
    if (seen.has(config.id)) duplicates.add(config.id);
    seen.add(config.id);
  }
  if (duplicates.size > 0) {
    return fail(
      `Duplicate configuration IDs. Nothing was imported.`,
      [...duplicates].map((id) => `"${id}" is used more than once.`)
    );
  }

  return { ok: true, configurations: configs };
}

/** "1 configuration", "3 configurations". */
export function countLabel(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

/** The success message after an import. */
export function importSuccessMessage(count: number): string {
  return `Imported ${countLabel(count, "configuration")}`;
}
