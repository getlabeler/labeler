/**
 * Pure logic of the Add/Edit configuration form: conversion between the form fields and the
 * canonical v1 stored schema, and the checks that run on Save. No React and no `chrome.*`.
 */
import type { ExtractionData } from "../molecules/ExtractionRow";
import {
  COOKIE_NAME_REQUIRED,
  META_NAME_REQUIRED,
  PATTERN_INVALID,
  STORAGE_KEY_REQUIRED,
  VARIABLE_NAME_INVALID,
  editorSourceOf,
  isDomainLevel,
  isKeyedValueSource,
  ownsPattern,
  type DomainLevel,
} from "../molecules/extraction-source-types";
import { mergeStoredExtraction } from "../molecules/extraction-merge";
import { bareName } from "../molecules/transformation-editing";
import { compilePattern, parseSlashPattern } from "../../engine/regex";
import { declaredVariables, validatePredicate } from "../../engine/predicates";
import {
  EXTRACTION_DEFAULTS,
  newConfigurationId,
  parseConfigurationItem,
  validateConfiguration,
  VARIABLE_NAME_RE,
  type Action,
  type Configuration,
  type Extraction,
  type Transformation,
  type Trigger,
  type ValidationIssue,
} from "../../schema";
import { triggerPattern } from "./trigger-pattern";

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

/** The canonical v1 extraction that the form fields of one editable row describe (without stored-only fields). */
export function buildFormExtraction(e: ExtractionData): Extraction {
  // Never persist synthetic React UI row IDs onto id-less stored extractions.
  const id = e.stored ? e.stored.id?.trim() || undefined : e.id?.trim() || undefined;
  const targetVariable = storedVariableName(e.targetVariable);
  const defaultValue =
    e.defaultValue !== undefined && e.defaultValue !== ""
      ? e.defaultValue
      : e.defaultValue === "" && e.stored?.defaultValue === ""
        ? ""
        : undefined;
  const base = {
    ...(id ? { id } : {}),
    targetVariable,
    ...(defaultValue !== undefined ? { defaultValue } : {}),
  };

  if (e.source === "domain") {
    const level: DomainLevel = isDomainLevel(e.domainLevel) ? e.domainLevel : "HOSTNAME";
    switch (level) {
      case "HOSTNAME":
        return { ...base, type: "url", part: "hostname" };
      case "TLD":
        return { ...base, type: "domain", part: "tld" };
      case "DOMAIN":
        return { ...base, type: "domain", part: "domain" };
      case "SUBDOMAIN_1":
        return { ...base, type: "subdomain", index: 1 };
      case "SUBDOMAIN_2":
        return { ...base, type: "subdomain", index: 2 };
      case "SUBDOMAIN_3":
        return { ...base, type: "subdomain", index: 3 };
      case "SUBDOMAIN_N":
        return {
          ...base,
          type: "subdomain",
          index: Math.max(1, e.subdomainIndex ?? EXTRACTION_DEFAULTS.subdomainIndex),
        };
    }
  }
  if (e.source === "path") {
    return { ...base, type: "url", part: "pathname" };
  }
  if (e.source === "query") {
    return { ...base, type: "query", key: (e.queryKey ?? "").trim() || "param" };
  }
  if (e.source === "local-storage" || e.source === "session-storage") {
    const jsonPath = e.jsonPath?.trim() || undefined;
    const pattern = storedPattern(e.pattern);
    return {
      ...base,
      type: e.source,
      key: (e.storageKey ?? "").trim(),
      ...(jsonPath ? { jsonPath } : {}),
      ...(pattern !== undefined ? { capture: { pattern } } : {}),
    };
  }
  if (e.source === "cookie") {
    const jsonPath = e.jsonPath?.trim() || undefined;
    const pattern = storedPattern(e.pattern);
    return {
      ...base,
      type: "cookie",
      key: (e.cookieName ?? "").trim(),
      ...(jsonPath ? { jsonPath } : {}),
      ...(pattern !== undefined ? { capture: { pattern } } : {}),
    };
  }
  if (e.source === "meta") {
    // "name" is the default, so the editor leaves it out unless the stored extraction already had "name".
    const storedAttribute = e.stored?.type === "meta" ? e.stored.attribute : undefined;
    const attribute =
      e.attribute === "property"
        ? "property"
        : e.attribute === "name" && storedAttribute === "name"
          ? "name"
          : undefined;
    const pattern = storedPattern(e.pattern);
    return {
      ...base,
      type: "meta",
      key: (e.metaName ?? "").trim(),
      ...(attribute ? { attribute } : {}),
      ...(pattern !== undefined ? { capture: { pattern } } : {}),
    };
  }
  if (e.source === "title") {
    // The page's own title (specs/02-extract/title/spec.md): no key, an optional pattern.
    const pattern = storedPattern(e.pattern);
    return { ...base, type: "title", ...(pattern !== undefined ? { capture: { pattern } } : {}) };
  }
  // Hash: the URL fragment, read as a URL component (specs/02-extract/url/spec.md).
  return { ...base, type: "url", part: "hash" };
}

/** Builds the stored extractions from the editor rows. Shared by Save and the live preview. */
export function buildExtractions(rows: ExtractionData[]): Extraction[] {
  return rows
    .filter((e) => Boolean(e.preserved) || Boolean(e.targetVariable && e.targetVariable.trim()))
    .map((e) => (e.preserved ? e.preserved : mergeStoredExtraction(e.stored, buildFormExtraction(e))));
}

function domainLevelOf(e: Extraction): { domainLevel?: DomainLevel; subdomainIndex?: number } {
  if (e.type === "url" && e.part === "hostname") return { domainLevel: "HOSTNAME" };
  if (e.type === "domain") return { domainLevel: e.part === "tld" ? "TLD" : "DOMAIN" };
  if (e.type === "subdomain") {
    const index = e.index ?? EXTRACTION_DEFAULTS.subdomainIndex;
    if (index === 1) return { domainLevel: "SUBDOMAIN_1", subdomainIndex: 1 };
    if (index === 2) return { domainLevel: "SUBDOMAIN_2", subdomainIndex: 2 };
    if (index === 3) return { domainLevel: "SUBDOMAIN_3", subdomainIndex: 3 };
    return { domainLevel: "SUBDOMAIN_N", subdomainIndex: index };
  }
  return {};
}

/** The editor rows for stored canonical v1 extractions. Uneditable extractions become read-only rows. */
export function rowsFromExtractions(extractions: Extraction[], now: number = Date.now()): ExtractionData[] {
  return extractions.map((e, i) => {
    const id = e.id || `ext-${i}-${now}`;
    const source = editorSourceOf(e);
    if (!source) {
      return {
        id,
        source: "domain",
        type: e.type,
        targetVariable: e.targetVariable,
        preserved: e,
      };
    }
    return {
      id,
      source,
      type: e.type,
      ...domainLevelOf(e),
      ...(e.type === "query" ? { queryKey: e.key } : {}),
      ...(e.type === "local-storage" || e.type === "session-storage" ? { storageKey: e.key } : {}),
      ...(e.type === "cookie" ? { cookieName: e.key } : {}),
      ...(e.type === "meta" ? { metaName: e.key, attribute: e.attribute } : {}),
      ...(e.type === "cookie" || e.type === "local-storage" || e.type === "session-storage"
        ? { jsonPath: e.jsonPath }
        : {}),
      ...(ownsPattern(source) ? { pattern: e.capture?.pattern } : {}),
      targetVariable: e.targetVariable,
      defaultValue: e.defaultValue,
      stored: e,
    };
  });
}

export { COOKIE_NAME_REQUIRED, META_NAME_REQUIRED, PATTERN_INVALID, STORAGE_KEY_REQUIRED, VARIABLE_NAME_INVALID };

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
 * - the Pattern of a cookie, storage, meta or page title row must pass the shared regex compiler;
 * - a non-empty variable name must match `VARIABLE_NAME_RE`.
 * When both key and pattern/variable apply, the key error shows first.
 */
export function extractionRowErrors(rows: readonly ExtractionData[]): Record<number, string> {
  const errors: Record<number, string> = {};
  rows.forEach((row, i) => {
    if (row.preserved) return;
    if (ownsPattern(row.source)) {
      if (isKeyedValueSource(row.source)) {
        const key = requiredKey(row);
        if (!(key.value ?? "").trim()) {
          errors[i] = key.message;
          return;
        }
      }
      const pattern = storedPattern(row.pattern);
      if (pattern !== undefined && !compilePattern(pattern).ok) {
        errors[i] = PATTERN_INVALID;
        return;
      }
    }
    const targetVar = storedVariableName(row.targetVariable || "");
    if (targetVar && !VARIABLE_NAME_RE.test(targetVar)) {
      errors[i] = VARIABLE_NAME_INVALID;
    }
  });
  return errors;
}

/** The row that "Add extraction" appends. */
export function newExtractionRow(): ExtractionData {
  return {
    id: `ext-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    source: "domain",
    type: "domain",
    domainLevel: "TLD",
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
    ...declaredVariables({
      extractions: extractionVariables.map((targetVariable) => ({ targetVariable })),
      transformations: steps,
    }),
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
    matchType: first?.type === "regex" ? "regex" : "exact",
  };
}

/**
 * Builds the canonical v1 trigger from the Stage 1 form fields, preserving optional fields
 * (`includeSubdomains` on `host`, `target` / `caseSensitive` on `regex`) when the trigger type
 * matches the existing first trigger.
 */
export function buildFormTrigger(
  pattern: string,
  matchType: TargetMatchType,
  existingFirst?: Trigger
): Trigger {
  if (matchType === "regex") {
    if (existingFirst?.type === "regex") {
      return { ...existingFirst, type: "regex", pattern };
    }
    return { type: "regex", target: "host", pattern };
  }
  if (existingFirst?.type === "host") {
    return { ...existingFirst, type: "host", pattern };
  }
  return { type: "host", pattern };
}

export type CheckResult<T> = { ok: true; value: T } | { ok: false; error: FormFieldError };

/** Checks the name and target fields. On success, gives the trimmed name and the stored pattern. */
export function checkNameAndTarget(
  name: string,
  domain: string,
  matchType: TargetMatchType,
  existingFirst?: Trigger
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
    let pattern = trimmedDomain;
    const isHostRegex = !existingFirst || existingFirst.type !== "regex" || existingFirst.target === "host";
    if (isHostRegex) {
      const slash = parseSlashPattern(trimmedDomain);
      if (slash) {
        if (slash.flags && slash.flags !== "i") {
          return {
            ok: false,
            error: {
              field: "regex",
              message: "Write the pattern without surrounding /.../ flags (matching is case-insensitive by default).",
            },
          };
        }
        pattern = slash.pattern;
      }
    }
    const compiled = compilePattern(pattern);
    if (!compiled.ok) {
      return { ok: false, error: { field: "regex", message: `Invalid regular expression: ${compiled.reason}` } };
    }
    return { ok: true, value: { name: trimmedName, pattern } };
  }
  // Editing an existing host trigger without changing the field preserves its stored pattern verbatim (including :port).
  if (existingFirst?.type === "host" && trimmedDomain === existingFirst.pattern) {
    return { ok: true, value: { name: trimmedName, pattern: existingFirst.pattern } };
  }
  // Host match: strip protocol, path, query, and hash while preserving explicit :port.
  const pattern = trimmedDomain
    .toLowerCase()
    .replace(/^https?:\/\//i, "")
    .replace(/[/?#].*$/, "");
  if (!pattern) {
    return { ok: false, error: { field: "target", message: "Target domain is required" } };
  }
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

const isPredicateIssue = (issue: ValidationIssue): boolean =>
  issue.path[0] === "actions" && issue.path[2] === "predicate";

export interface EditorValidationResult {
  ok: boolean;
  /** Layer 2 errors plus predicate warnings, all of which block saving in the side panel editor. */
  blocking: ValidationIssue[];
  /** Non-blocking Layer 2 warnings shown to the user without blocking save. */
  warnings: ValidationIssue[];
}

/**
 * Runs Layer 1 structural (`parseConfigurationItem`) and Layer 2 semantic (`validateConfiguration`)
 * validation for the side panel editor (`01-target-schema.md` §8):
 * blocks on Layer 1 errors, all Layer 2 errors, AND invalid/undeclared action predicate warnings,
 * while returning other warnings as non-blocking.
 */
export function validateEditorConfiguration(config: Configuration): EditorValidationResult {
  const layer1 = parseConfigurationItem(config);
  if (!layer1.ok) {
    return { ok: false, blocking: layer1.issues, warnings: [] };
  }
  const result = validateConfiguration(layer1.config);
  const predicateWarnings = result.warnings.filter(isPredicateIssue);
  const warnings = result.warnings.filter((w) => !isPredicateIssue(w));
  const blocking = [...result.errors, ...predicateWarnings];
  return { ok: blocking.length === 0, blocking, warnings };
}

/** Formats a Layer 2 `ValidationIssue` for the editor's general error or warning banner. */
export function formatValidationIssue(issue: ValidationIssue): string {
  const [section, index, field] = issue.path;
  if (section === "actions" && typeof index === "number") {
    if (field === "predicate") return `Action #${index + 1} predicate: ${issue.message}`;
    return `Action #${index + 1}: ${issue.message}`;
  }
  if (section === "extractions" && typeof index === "number") {
    return `Extraction #${index + 1}: ${issue.message}`;
  }
  if (section === "transformations" && typeof index === "number") {
    return `Step #${index + 1}: ${issue.message}`;
  }
  return issue.message;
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

/** A new, enabled configuration (omits default `enabled: true`). */
export function newConfiguration(form: ConfigurationFormResult, id: string = newConfigurationId()): Configuration {
  return {
    id,
    name: form.name,
    triggers: [form.trigger],
    extractions: form.extractions,
    transformations: form.transformations,
    actions: form.actions,
  };
}
