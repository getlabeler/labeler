/**
 * Pure logic of the Add/Edit configuration form: conversion between the form fields and the
 * stored schema, and the checks that run on Save. No React and no `chrome.*`, so it is unit-tested.
 */
import type { ExtractionData } from "../molecules/ExtractionRow";
import {
  COOKIE_NAME_REQUIRED,
  META_NAME_REQUIRED,
  PATTERN_INVALID,
  STORAGE_KEY_REQUIRED,
  editorSourceOf,
  isKeyedValueSource,
  ownsJsonPath,
} from "../molecules/extraction-source-types";
import { mergeStoredExtraction } from "../molecules/extraction-merge";
import { bareName } from "../molecules/transformation-editing";
import { compilePattern, parseSlashPattern } from "../../engine/regex";
import { validatePredicate } from "../../engine/predicates";
import { normaliseDomainSourceVariable } from "../../schema";
import type {
  Action,
  Configuration,
  CookieExtraction,
  DomainSourceVariable,
  Extraction,
  MetaExtraction,
  StorageExtraction,
  Transformation,
  Trigger,
} from "../../schema";
import { triggerPattern } from "./trigger-pattern";
import { newConfigurationId } from "../../schema/configuration";

export type TargetMatchType = "exact" | "regex";

/** A save-blocking problem that belongs to one form field. */
export interface FormFieldError {
  field: "name" | "target" | "regex";
  message: string;
}

/** A variable name as stored: trimmed and without a leading `$`. */
export function storedVariableName(name: string): string {
  return name.trim().replace(/^\$/, "");
}

/** A Pattern as stored: as typed (spaces can be part of a regex), or undefined when empty or only whitespace. */
function storedPattern(pattern: string | undefined): string | undefined {
  return pattern && pattern.trim() ? pattern : undefined;
}

/** The extraction that the form fields of one editable row describe (without stored-only fields). */
export function buildFormExtraction(e: ExtractionData): Extraction {
  const targetVariable = storedVariableName(e.targetVariable);
  const defaultValue = e.defaultValue || undefined;
  // `source` is the row's discriminator; a stale `type` must never turn a row into a domain row.
  if (e.source === "domain") {
    // Same normaliser and default as ExtractionRow, so the saved value matches the option the user sees.
    const sourceVariable: DomainSourceVariable =
      normaliseDomainSourceVariable(e.sourceVariable) ??
      normaliseDomainSourceVariable(e.subdomainLevel) ??
      "HOSTNAME";
    return {
      type: "domain",
      sourceVariable,
      targetVariable,
      defaultValue,
      ...(sourceVariable === "SUBDOMAIN_N" ? { subdomainIndex: e.subdomainIndex ?? 1 } : {}),
    };
  }
  if (e.source === "path") {
    return { type: "path", targetVariable, defaultValue };
  }
  if (e.source === "query") {
    return { type: "query_parameter", paramKey: e.queryKey || "param", targetVariable, defaultValue };
  }
  if (e.source === "localStorage" || e.source === "sessionStorage") {
    // Standard stored form (specs/02-extract/spec.md §2). Empty optional fields are left out.
    const storage: StorageExtraction = {
      type: e.source,
      key: (e.storageKey ?? "").trim(),
      jsonPath: e.jsonPath?.trim() || undefined,
      pattern: storedPattern(e.pattern),
      targetVariable,
      defaultValue,
    };
    return storage;
  }
  if (e.source === "cookie") {
    // Standard stored form (specs/02-extract/cookies/spec.md §2). Empty optional fields are left out.
    const cookie: CookieExtraction = {
      type: "cookie",
      key: (e.cookieName ?? "").trim(),
      jsonPath: e.jsonPath?.trim() || undefined,
      pattern: storedPattern(e.pattern),
      targetVariable,
      defaultValue,
    };
    return cookie;
  }
  if (e.source === "meta") {
    // Standard stored form (specs/02-extract/meta-tag/spec.md §2). "name" is the default, so the
    // editor leaves it out, unless the stored extraction already said "name" (an unchanged save keeps it).
    const storedAttribute = (e.stored as { metaAttribute?: unknown } | undefined)?.metaAttribute;
    const meta: MetaExtraction = {
      type: "meta",
      key: (e.metaName ?? "").trim(),
      metaAttribute:
        e.metaAttribute === "property" ? "property" : e.metaAttribute === "name" && storedAttribute === "name" ? "name" : undefined,
      pattern: storedPattern(e.pattern),
      targetVariable,
      defaultValue,
    };
    return meta;
  }
  // Hash: the URL fragment, read as a URL component (specs/02-extract/url/spec.md).
  return { type: "url", key: "hash", targetVariable, defaultValue };
}

/** Builds the stored extractions from the editor rows. Shared by Save and the live preview. */
export function buildExtractions(rows: ExtractionData[]): Extraction[] {
  return rows
    .filter((e) => Boolean(e.preserved) || Boolean(e.targetVariable && e.targetVariable.trim()))
    .map((e) => (e.preserved ? e.preserved : mergeStoredExtraction(e.stored, buildFormExtraction(e))));
}

/** The editor rows for stored extractions. Extractions the editor cannot edit become read-only rows. */
export function rowsFromExtractions(extractions: Extraction[], now: number = Date.now()): ExtractionData[] {
  return extractions.map((e, i) => {
    const id = e.id || `ext-${i}-${now}`;
    const source = editorSourceOf(e);
    if (!source) {
      return {
        id,
        source: "domain",
        type: e.type,
        targetVariable: (e.targetVariable || e.variable || "").replace(/^\$/, ""),
        preserved: e,
      };
    }
    return {
      id,
      source,
      type: e.type,
      sourceVariable: e.sourceVariable,
      subdomainLevel: e.sourceVariable || e.subdomainLevel,
      subdomainIndex: e.subdomainIndex,
      queryKey: source === "query" ? e.paramKey || e.key : undefined,
      ...(source === "localStorage" || source === "sessionStorage" ? { storageKey: e.key ?? "" } : {}),
      ...(source === "cookie" ? { cookieName: e.key ?? "" } : {}),
      ...(source === "meta"
        ? {
            metaName: e.key ?? "",
            // editorSourceOf only lets "name", "property" or no value through.
            metaAttribute: (e as { metaAttribute?: "name" | "property" }).metaAttribute,
          }
        : {}),
      ...(ownsJsonPath(source) ? { jsonPath: (e as { jsonPath?: string }).jsonPath } : {}),
      ...(isKeyedValueSource(source) ? { pattern: (e as { pattern?: string }).pattern } : {}),
      targetVariable: e.targetVariable || e.variable || "",
      defaultValue: e.defaultValue,
      stored: e,
    };
  });
}

export { COOKIE_NAME_REQUIRED, META_NAME_REQUIRED, PATTERN_INVALID, STORAGE_KEY_REQUIRED };

/** The required key of a keyed row, and the message when it is empty. */
function requiredKey(row: ExtractionData): { value: string | undefined; message: string } {
  switch (row.source) {
    case "cookie":
      return { value: row.cookieName, message: COOKIE_NAME_REQUIRED };
    case "meta":
      return { value: row.metaName, message: META_NAME_REQUIRED };
    default:
      return { value: row.storageKey, message: STORAGE_KEY_REQUIRED };
  }
}

/**
 * Save-blocking problems of the editable extraction rows, by row index
 * (specs/06-user-interface/spec.md, Stage 2):
 * - a storage row needs a Storage Key, a cookie row a Cookie Name and a meta row a Meta Name,
 *   that is not empty after trimming;
 * - the Pattern of a cookie, storage or meta row must pass the shared regex compiler.
 * When both apply, the key error shows.
 */
export function extractionRowErrors(rows: readonly ExtractionData[]): Record<number, string> {
  const errors: Record<number, string> = {};
  rows.forEach((row, i) => {
    if (row.preserved || !isKeyedValueSource(row.source)) return;
    const key = requiredKey(row);
    if (!(key.value ?? "").trim()) {
      errors[i] = key.message;
      return;
    }
    const pattern = storedPattern(row.pattern);
    if (pattern !== undefined && !compilePattern(pattern).ok) errors[i] = PATTERN_INVALID;
  });
  return errors;
}

/** The row that "Add extraction" appends. */
export function newExtractionRow(): ExtractionData {
  return {
    id: `ext-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    source: "domain",
    type: "domain",
    sourceVariable: "TLD",
    targetVariable: "SITE_TLD",
  };
}

/** The variable names that the extraction rows declare, without `$`. */
export function extractionVariableNames(rows: ExtractionData[]): string[] {
  return rows.map((e) => bareName((e.targetVariable || "").trim())).filter(Boolean);
}

/** Variables a predicate may use: extraction targets and step outputs (predicates spec rule 7). */
export function declaredVariableNames(extractionVariables: string[], steps: Transformation[]): string[] {
  return [
    ...new Set([...extractionVariables, ...steps.map((s) => s.targetVariable || s.sourceVariable).filter(Boolean)]),
  ];
}

/** The target field of a new form: the host name of the current tab, or "" for browser pages. */
export function hostnameForNewForm(url: string | null): string {
  if (!url) return "";
  try {
    const u = new URL(url);
    return u.hostname && !u.protocol.startsWith("chrome") ? u.hostname : "";
  } catch {
    return "";
  }
}

/** The target fields of a stored configuration (its first trigger). */
export function targetFieldsOf(configuration: Configuration): { domain: string; matchType: TargetMatchType } {
  const first = configuration.triggers?.[0];
  return {
    domain: triggerPattern(first),
    matchType: first?.matchType === "regex" || first?.type === "regex" ? "regex" : "exact",
  };
}

export type CheckResult<T> = { ok: true; value: T } | { ok: false; error: FormFieldError };

/** Checks the name and target fields. On success, gives the trimmed name and the stored pattern. */
export function checkNameAndTarget(
  name: string,
  domain: string,
  matchType: TargetMatchType
): CheckResult<{ name: string; pattern: string }> {
  const trimmedName = name.trim();
  if (!trimmedName) {
    return { ok: false, error: { field: "name", message: "Configuration name is required" } };
  }
  const trimmedDomain = domain.trim();
  if (!trimmedDomain) {
    return matchType === "regex"
      ? { ok: false, error: { field: "regex", message: "Regular expression is required" } }
      : { ok: false, error: { field: "target", message: "Target domain is required" } };
  }
  if (matchType === "regex") {
    const slash = parseSlashPattern(trimmedDomain);
    const compiled = slash ? compilePattern(slash.pattern, slash.flags) : compilePattern(trimmedDomain);
    if (!compiled.ok) {
      return { ok: false, error: { field: "regex", message: `Invalid regular expression: ${compiled.reason}` } };
    }
    return { ok: true, value: { name: trimmedName, pattern: trimmedDomain } };
  }
  // Exact match: strip the protocol, the path and the port.
  const pattern = trimmedDomain
    .toLowerCase()
    .replace(/^https?:\/\//i, "")
    .replace(/\/.*$/, "")
    .replace(/:\d+$/, "");
  return { ok: true, value: { name: trimmedName, pattern } };
}

/**
 * The first invalid predicate of the stored actions, as a form message. The action at
 * `skipIndex` is the one in the open editor; its draft predicate is checked separately.
 */
export function storedPredicateProblem(
  actions: Action[],
  declared: Set<string>,
  skipIndex: number | null
): string | null {
  for (let i = 0; i < actions.length; i++) {
    if (i === skipIndex) continue;
    const stored = actions[i].predicate;
    const problem = typeof stored === "string" ? validatePredicate(stored, declared) : null;
    if (problem) return `Action #${i + 1} predicate: ${problem.message}`;
  }
  return null;
}

/** The fields of a configuration that the form owns. */
export interface ConfigurationFormResult {
  name: string;
  trigger: Trigger;
  extractions: Extraction[];
  transformations: Transformation[];
  actions: Action[];
}

/** The patch for an edited configuration. Triggers after the first one are kept. */
export function configurationUpdate(existing: Configuration, form: ConfigurationFormResult): Partial<Configuration> {
  return {
    name: form.name,
    triggers: [form.trigger, ...(existing.triggers?.slice(1) || [])],
    extractions: form.extractions,
    transformations: form.transformations,
    actions: form.actions,
  };
}

export { newConfigurationId };

/** A new, active configuration. */
export function newConfiguration(form: ConfigurationFormResult, id: string = newConfigurationId()): Configuration {
  return {
    id,
    name: form.name,
    isActive: true,
    triggers: [form.trigger],
    extractions: form.extractions,
    transformations: form.transformations,
    actions: form.actions,
  };
}
