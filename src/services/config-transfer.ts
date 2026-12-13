import type { Configuration } from "../schema/configuration";
import {
  CONFIGURATION_FILE_SCHEMA_URL,
  CONFIGURATION_FILE_TITLE,
  type ConfigurationFile,
} from "../schema/configuration-file";
import { parseConfigurationFile } from "../schema/parse";
import type { ValidationIssue } from "../schema/validate";
import { SCHEMA_VERSION } from "../schema/values";

/**
 * Pure export and import logic (specs/05-configuration/import-export/spec.md).
 * Nothing here reads or writes storage: the side panel passes the stored
 * configurations in and writes the parsed result out.
 */

/** Builds the canonical v1 export envelope. `now` sets `metadata.updatedAt`. */
export function buildConfigurationFile(configurations: Configuration[], now: Date = new Date()): ConfigurationFile {
  return {
    $schema: CONFIGURATION_FILE_SCHEMA_URL,
    schemaVersion: SCHEMA_VERSION,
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
  | { ok: true; configurations: Configuration[]; warnings: ValidationIssue[] }
  | { ok: false; error: string; details: string[] };

const fail = (error: string, details: string[] = []): ImportParseResult => ({ ok: false, error, details });

/**
 * Parses and validates full import text against the canonical v1 `ConfigurationFile` envelope.
 * Runs pre-parse version gate -> Layer 1 structural -> Layer 2 semantic checks.
 * Blocks on errors only; non-blocking Layer 2 warnings are returned alongside valid configurations.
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

  const parsed = parseConfigurationFile(raw);
  if (!parsed.ok) {
    return fail(parsed.error, parsed.details);
  }

  return {
    ok: true,
    configurations: parsed.configurations,
    warnings: parsed.warnings,
  };
}

/** "1 configuration", "3 configurations". */
export function countLabel(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

/** The success message after an import. */
export function importSuccessMessage(count: number): string {
  return `Imported ${countLabel(count, "configuration")}`;
}
