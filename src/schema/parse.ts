/**
 * Orchestrates v1 configuration parsing:
 *   1. Pre-parse `schemaVersion` gate (runs before Layer 1 Zod parsing)
 *   2. Migration hook (identity for v1; future v1 -> v2 transforms live here)
 *   3. Layer 1 structural Zod validation (`configuration.ts`, `configuration-file.ts`)
 *   4. Layer 2 semantic validation (`validate.ts`) — on write paths only
 *
 * Storage loading uses `parseStoredLibrary` / `parseConfigurationItem` (version gate +
 * Layer 1 only, per item) so a single corrupt entry or a future stricter Layer 2 rule
 * never drops healthy stored configurations.
 */
import { configurationSchema, type Configuration } from "./configuration";
import {
  configurationFileSchema,
  libraryDocumentSchema,
  type ConfigurationFile,
} from "./configuration-file";
import { SCHEMA_VERSION } from "./values";
import {
  validateBundle,
  validateConfiguration,
  type ValidationIssue,
} from "./validate";

export const NEWER_SCHEMA_VERSION_ERROR = "This file is from a newer Labeler. Update Labeler.";

/**
 * An item that failed Layer 1 validation and was excluded from the result.
 * `index` is the item's 0-based position in the source array.
 */
export interface RejectedConfiguration {
  index: number;
  id?: string;
  error: string;
}

export type ParseItemResult =
  | { ok: true; config: Configuration }
  | { ok: false; error: string; issues: ValidationIssue[] };

/** A stored item paired with its Layer 1 parsed configuration (or null when invalid). */
export interface StoredLibraryEntry {
  raw: unknown;
  config: Configuration | null;
}

export interface StoredLibraryParseResult {
  configs: Configuration[];
  rejected: RejectedConfiguration[];
  /** Raw items from `configurations` (valid and invalid) for preserving corrupt items on writes. */
  items: unknown[];
  /** Paired raw/parsed entries from a single Layer 1 pass (avoids double parsing on writes). */
  entries: StoredLibraryEntry[];
  versionError?: string;
}

export type ParseConfigurationFileResult =
  | {
      ok: true;
      file: ConfigurationFile;
      configurations: Configuration[];
      warnings: ValidationIssue[];
    }
  | {
      ok: false;
      kind: "version" | "envelope" | "items" | "semantic";
      error: string;
      details: string[];
      warnings: ValidationIssue[];
    };

export type ParseSingleConfigurationResult =
  | {
      ok: true;
      configuration: Configuration;
      warnings: ValidationIssue[];
    }
  | {
      ok: false;
      kind: "version" | "empty" | "many" | "invalid";
      count?: number;
      error: string;
      details: string[];
      warnings: ValidationIssue[];
    };

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function formatIssue(issue: { path: ReadonlyArray<PropertyKey>; message: string }): string {
  const path = issue.path.map(String).join(".");
  return path ? `${path}: ${issue.message}` : issue.message;
}

function formatIssues(issues: ReadonlyArray<{ path: ReadonlyArray<PropertyKey>; message: string }>): string {
  return issues.map(formatIssue).join("; ");
}

export function rawItemId(item: unknown): string | undefined {
  if (isPlainObject(item) && typeof item.id === "string") {
    return item.id;
  }
  return undefined;
}

/**
 * Pre-parse `schemaVersion` gate. Runs before Layer 1 Zod parsing so a file from a newer
 * Labeler immediately surfaces the upgrade message instead of a confusing structural error.
 */
export function checkSchemaVersion(raw: unknown): string | null {
  if (!isPlainObject(raw)) {
    return 'Expected a v1 JSON object with "schemaVersion": 1 and a "configurations" array.';
  }
  const version = raw.schemaVersion;
  if (typeof version === "number" && Number.isInteger(version) && version > SCHEMA_VERSION) {
    return NEWER_SCHEMA_VERSION_ERROR;
  }
  if (version !== SCHEMA_VERSION) {
    return `Missing or unsupported "schemaVersion". Expected integer "schemaVersion": ${SCHEMA_VERSION}.`;
  }
  return null;
}

/**
 * Migration hook between the version gate and Layer 1 parsing.
 * Identity for v1; future schema versions transform payloads here.
 */
function migrateEnvelope(raw: Record<string, unknown>): Record<string, unknown> {
  return raw;
}

/**
 * Validates one raw item against Layer 1 (`configurationSchema`) only.
 * Used by the storage loader so each item is checked independently without Layer 2 drops.
 */
export function parseConfigurationItem(item: unknown): ParseItemResult {
  const result = configurationSchema.safeParse(item);
  if (result.success) {
    return { ok: true, config: result.data };
  }
  return {
    ok: false,
    error: formatIssues(result.error.issues),
    issues: result.error.issues.map((issue) => ({
      path: issue.path,
      message: issue.message,
      severity: "error" as const,
    })),
  };
}

/** Validates an array of raw items with Layer 1 only, collecting valid configs, rejections, and paired entries. */
export function validateItems(items: unknown[]): {
  configs: Configuration[];
  rejected: RejectedConfiguration[];
  entries: StoredLibraryEntry[];
} {
  const configs: Configuration[] = [];
  const rejected: RejectedConfiguration[] = [];
  const entries: StoredLibraryEntry[] = [];
  items.forEach((item, index) => {
    const result = parseConfigurationItem(item);
    if (result.ok) {
      configs.push(result.config);
      entries.push({ raw: item, config: result.config });
    } else {
      rejected.push({ index, id: rawItemId(item), error: result.error });
      entries.push({ raw: item, config: null });
    }
  });
  return { configs, rejected, entries };
}

/**
 * Parses the local storage `"library"` document (`{ schemaVersion: 1, configurations: [...] }`).
 * Runs the pre-parse version gate + Layer 1 per-item validation only (never Layer 2).
 */
export function parseStoredLibrary(raw: unknown): StoredLibraryParseResult {
  if (raw === undefined || raw === null) {
    return { configs: [], rejected: [], items: [], entries: [] };
  }

  const versionError = checkSchemaVersion(raw);
  if (versionError) {
    return { configs: [], rejected: [], items: [], entries: [], versionError };
  }

  const migrated = migrateEnvelope(raw as Record<string, unknown>);
  const docResult = libraryDocumentSchema.safeParse(migrated);
  if (!docResult.success) {
    return {
      configs: [],
      rejected: [],
      items: [],
      entries: [],
      versionError: formatIssues(docResult.error.issues),
    };
  }

  const items = docResult.data.configurations;
  const { configs, rejected, entries } = validateItems(items);
  return { configs, rejected, items, entries };
}

/**
 * Parses and validates a full v1 `ConfigurationFile` (for import).
 * Runs pre-parse version gate -> Layer 1 envelope -> Layer 1 per item -> Layer 2 bundle checks.
 * Blocks on errors only; Layer 2 warnings are returned alongside the valid configurations.
 */
export function parseConfigurationFile(raw: unknown): ParseConfigurationFileResult {
  if (!isPlainObject(raw)) {
    return {
      ok: false,
      kind: "envelope",
      error: 'Invalid configuration file. Expected a v1 JSON object with "schemaVersion": 1 and a "configurations" array.',
      details: [],
      warnings: [],
    };
  }

  const versionError = checkSchemaVersion(raw);
  if (versionError) {
    return {
      ok: false,
      kind: "version",
      error: versionError,
      details: [],
      warnings: [],
    };
  }

  const migrated = migrateEnvelope(raw);
  const envResult = configurationFileSchema.safeParse(migrated);
  if (!envResult.success) {
    return {
      ok: false,
      kind: "envelope",
      error: "Invalid configuration file envelope.",
      details: envResult.error.issues.map(formatIssue),
      warnings: [],
    };
  }

  const { configs, rejected } = validateItems(envResult.data.configurations);
  if (rejected.length > 0) {
    const n = rejected.length;
    return {
      ok: false,
      kind: "items",
      error: `${n} ${n === 1 ? "item is" : "items are"} not valid. Nothing was imported.`,
      details: rejected.map(
        (r) => `Item ${r.index + 1}${r.id !== undefined ? ` ("${r.id}")` : ""}: ${r.error}`
      ),
      warnings: [],
    };
  }

  const semantic = validateBundle(configs);
  if (!semantic.ok) {
    const duplicateIdErrors = semantic.errors.filter(
      (issue) => issue.path.length === 3 && issue.path[0] === "configurations" && issue.path[2] === "id"
    );
    const onlyDuplicateIds = duplicateIdErrors.length === semantic.errors.length;
    return {
      ok: false,
      kind: "semantic",
      error: onlyDuplicateIds
        ? "Duplicate configuration IDs. Nothing was imported."
        : "Validation failed. Nothing was imported.",
      details: semantic.errors.map(formatIssue),
      warnings: semantic.warnings,
    };
  }

  const file: ConfigurationFile = {
    ...(envResult.data.$schema !== undefined ? { $schema: envResult.data.$schema } : {}),
    schemaVersion: envResult.data.schemaVersion,
    ...(envResult.data.metadata !== undefined ? { metadata: envResult.data.metadata } : {}),
    configurations: configs,
  };

  return {
    ok: true,
    file,
    configurations: configs,
    warnings: semantic.warnings,
  };
}

/** True when `raw` looks like a standalone bare `Configuration` object (`id`, `name`). */
export function isSingleConfigurationObject(raw: unknown): raw is Record<string, unknown> {
  return isPlainObject(raw) && "id" in raw && "name" in raw;
}

const NO_SINGLE_CONFIGURATION_ERROR =
  "No configuration found. Paste a share code or the JSON of one configuration.";
const INVALID_SINGLE_CONFIGURATION_ERROR = "The configuration is not valid.";

/**
 * Parses and validates a single configuration for Share / Paste:
 * accepts either a v1 `ConfigurationFile` envelope with exactly 1 item OR a single bare
 * `Configuration` object. Runs version gate (for envelopes) -> Layer 1 -> Layer 2.
 */
export function parseSingleConfiguration(raw: unknown): ParseSingleConfigurationResult {
  if (!isPlainObject(raw)) {
    return {
      ok: false,
      kind: "empty",
      error: NO_SINGLE_CONFIGURATION_ERROR,
      details: [],
      warnings: [],
    };
  }

  let candidate: unknown;

  if ("schemaVersion" in raw || "configurations" in raw) {
    const versionError = checkSchemaVersion(raw);
    if (versionError) {
      return {
        ok: false,
        kind: "version",
        error: versionError,
        details: [],
        warnings: [],
      };
    }

    const migrated = migrateEnvelope(raw);
    const envResult = configurationFileSchema.safeParse(migrated);
    if (!envResult.success) {
      return {
        ok: false,
        kind: "invalid",
        error: INVALID_SINGLE_CONFIGURATION_ERROR,
        details: envResult.error.issues.map(formatIssue),
        warnings: [],
      };
    }

    const items = envResult.data.configurations;
    if (items.length === 0) {
      return {
        ok: false,
        kind: "empty",
        error: NO_SINGLE_CONFIGURATION_ERROR,
        details: [],
        warnings: [],
      };
    }
    if (items.length > 1) {
      return {
        ok: false,
        kind: "many",
        count: items.length,
        error: `This holds ${items.length} configurations. Use ⋮ → Import / Export… to import a file of many.`,
        details: [],
        warnings: [],
      };
    }
    candidate = items[0];
  } else if (isSingleConfigurationObject(raw)) {
    candidate = raw;
  } else {
    return {
      ok: false,
      kind: "empty",
      error: NO_SINGLE_CONFIGURATION_ERROR,
      details: [],
      warnings: [],
    };
  }

  const parsed = configurationSchema.safeParse(candidate);
  if (!parsed.success) {
    return {
      ok: false,
      kind: "invalid",
      error: INVALID_SINGLE_CONFIGURATION_ERROR,
      details: parsed.error.issues.map(formatIssue),
      warnings: [],
    };
  }

  const semantic = validateConfiguration(parsed.data);
  if (!semantic.ok) {
    return {
      ok: false,
      kind: "invalid",
      error: INVALID_SINGLE_CONFIGURATION_ERROR,
      details: semantic.errors.map(formatIssue),
      warnings: semantic.warnings,
    };
  }

  return {
    ok: true,
    configuration: parsed.data,
    warnings: semantic.warnings,
  };
}
