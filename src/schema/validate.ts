/**
 * Layer 2 semantic validator for v1 configurations (specs/05-configuration/json-schema/spec.md).
 *
 * This module MUST remain 100% Zod-free (type-only imports from schema files) so any caller,
 * including side panel editor and engine helpers, can run semantic checks without pulling Zod
 * into content scripts.
 */
import type { Action, Configuration } from "./configuration";
import type { ConfigurationFile } from "./configuration-file";
import { TRANSFORMATION_DEFAULTS } from "./values";
import { compilePattern } from "../engine/regex";
import { validatePredicate } from "../engine/predicates";

export type ValidationSeverity = "error" | "warning";

export interface ValidationIssue {
  path: PropertyKey[];
  message: string;
  severity: ValidationSeverity;
}

export interface ValidationResult<T = void> {
  /** True when `errors.length === 0` (warnings do not make `ok` false). */
  ok: boolean;
  value?: T;
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
}

const VALID_TEMPLATE_TOKEN_RE = /^\$([a-zA-Z][a-zA-Z0-9_]*)$/;
const MUSTACHE_TOKEN_RE = /\{\{([\s\S]*?)\}\}/g;
const BARE_VARIABLE_RE = /(?<![a-zA-Z0-9_$])\$([a-zA-Z][a-zA-Z0-9_]*)\b/g;

function actionText(action: Action): string | undefined {
  return action.type === "page-border" ? undefined : action.text;
}

/**
 * Returns the set of all variables declared by a configuration:
 * every extraction `targetVariable` plus every transformation output (`targetVariable ?? sourceVariable`).
 */
export function collectDeclaredVariables(
  config: Pick<Configuration, "extractions" | "transformations">
): Set<string> {
  const declared = new Set<string>();
  for (const ext of config.extractions ?? []) {
    declared.add(ext.targetVariable);
  }
  for (const step of config.transformations ?? []) {
    declared.add(step.targetVariable ?? step.sourceVariable);
  }
  return declared;
}

/**
 * Runs Layer 2 semantic checks on a single structurally valid v1 `Configuration`.
 *
 * Errors (block import, share paste, and editor save):
 * - Duplicate `transformation.id`
 * - Duplicate extraction `targetVariable`
 * - Invalid RE2 regex (`regex` trigger, extraction `capture.pattern`, `regex-replace.pattern`)
 * - Duplicate flags in `regex-replace.flags`
 * - `banner.positionMode` present when `position === "bottom"`
 * - Invalid or undeclared `{{...}}` template token in action `text`
 *
 * Warnings (allowed on import/share; editor blocks save on predicate warnings):
 * - Invalid or undeclared action `predicate`
 * - Bare `$NAME` matching a declared variable outside `{{ }}` in action `text`
 * - `host` trigger whose `pattern` starts with `*.` and has `includeSubdomains: true`
 * - Transformation referencing an undeclared `sourceVariable` (or `coalesce.others`)
 */
export function validateConfiguration(config: Configuration): ValidationResult<Configuration> {
  const errors: ValidationIssue[] = [];
  const warnings: ValidationIssue[] = [];

  // Stage 1: Triggers
  config.triggers.forEach((trigger, index) => {
    if (trigger.type === "host") {
      if (trigger.pattern.startsWith("*.") && trigger.includeSubdomains === true) {
        warnings.push({
          path: ["triggers", index, "includeSubdomains"],
          message: `Pattern "${trigger.pattern}" already matches subdomains with "*.". Omit includeSubdomains for subdomains only, or remove "*." to include the apex domain.`,
          severity: "warning",
        });
      }
      return;
    }

    const compiled = compilePattern(trigger.pattern, trigger.caseSensitive ? "" : "i");
    if (!compiled.ok) {
      errors.push({
        path: ["triggers", index, "pattern"],
        message: `Invalid regex pattern: ${compiled.reason}`,
        severity: "error",
      });
    }
  });

  // Stage 2: Extractions
  const seenTargets = new Set<string>();
  (config.extractions ?? []).forEach((extraction, index) => {
    if (seenTargets.has(extraction.targetVariable)) {
      errors.push({
        path: ["extractions", index, "targetVariable"],
        message: `Duplicate extraction targetVariable "${extraction.targetVariable}". Use distinct variable names and a coalesce transformation for fallbacks.`,
        severity: "error",
      });
    } else {
      seenTargets.add(extraction.targetVariable);
    }

    if (extraction.capture) {
      const compiled = compilePattern(extraction.capture.pattern);
      if (!compiled.ok) {
        errors.push({
          path: ["extractions", index, "capture", "pattern"],
          message: `Invalid capture regex pattern: ${compiled.reason}`,
          severity: "error",
        });
      }
    }
  });

  // Stage 3: Transformations
  const seenStepIds = new Set<string>();
  const available = new Set<string>(seenTargets);
  (config.transformations ?? []).forEach((step, index) => {
    if (seenStepIds.has(step.id)) {
      errors.push({
        path: ["transformations", index, "id"],
        message: `Duplicate transformation id "${step.id}".`,
        severity: "error",
      });
    } else {
      seenStepIds.add(step.id);
    }

    if (!available.has(step.sourceVariable)) {
      warnings.push({
        path: ["transformations", index, "sourceVariable"],
        message: `Variable "${step.sourceVariable}" is not declared by an extraction or an earlier transformation.`,
        severity: "warning",
      });
    }

    if (step.operation === "coalesce") {
      step.others.forEach((other, otherIndex) => {
        if (!available.has(other)) {
          warnings.push({
            path: ["transformations", index, "others", otherIndex],
            message: `Variable "${other}" is not declared by an extraction or an earlier transformation.`,
            severity: "warning",
          });
        }
      });
    }

    if (step.operation === "regex-replace") {
      const flags = step.flags ?? TRANSFORMATION_DEFAULTS.regexReplace.flags;
      const seenFlags = new Set<string>();
      let duplicateFlag: string | undefined;
      for (const ch of flags) {
        if (seenFlags.has(ch)) {
          duplicateFlag = ch;
          break;
        }
        seenFlags.add(ch);
      }
      if (duplicateFlag !== undefined) {
        errors.push({
          path: ["transformations", index, "flags"],
          message: `Duplicate regex flag "${duplicateFlag}" in flags "${flags}".`,
          severity: "error",
        });
      }
      const compileFlags = duplicateFlag !== undefined ? [...seenFlags].join("") : flags;
      const compiled = compilePattern(step.pattern, compileFlags);
      if (!compiled.ok) {
        errors.push({
          path: ["transformations", index, "pattern"],
          message: `Invalid regex pattern: ${compiled.reason}`,
          severity: "error",
        });
      }
    }

    available.add(step.targetVariable ?? step.sourceVariable);
  });

  // Stage 4: Actions
  const declared = available;
  (config.actions ?? []).forEach((action, index) => {
    if (action.type === "banner" && action.position === "bottom" && action.positionMode !== undefined) {
      errors.push({
        path: ["actions", index, "positionMode"],
        message: `positionMode is only supported for top banners (position: "top").`,
        severity: "error",
      });
    }

    if (action.predicate !== undefined) {
      const problem = validatePredicate(action.predicate, declared);
      if (problem) {
        warnings.push({
          path: ["actions", index, "predicate"],
          message: problem.message,
          severity: "warning",
        });
      }
    }

    const text = actionText(action);
    if (text !== undefined) {
      for (const match of text.matchAll(MUSTACHE_TOKEN_RE)) {
        const token = match[0];
        const inner = match[1].trim();
        const varMatch = VALID_TEMPLATE_TOKEN_RE.exec(inner);
        if (!varMatch) {
          errors.push({
            path: ["actions", index, "text"],
            message: `Invalid template token "${token}". Use "{{$VARIABLE}}" with a declared variable.`,
            severity: "error",
          });
          continue;
        }
        const varName = varMatch[1];
        if (!declared.has(varName)) {
          errors.push({
            path: ["actions", index, "text"],
            message: `Template token "${token}" references undeclared variable "$${varName}".`,
            severity: "error",
          });
        }
      }

      const stripped = text.replace(MUSTACHE_TOKEN_RE, " ");
      const warnedBare = new Set<string>();
      for (const match of stripped.matchAll(BARE_VARIABLE_RE)) {
        const varName = match[1];
        if (declared.has(varName) && !warnedBare.has(varName)) {
          warnedBare.add(varName);
          warnings.push({
            path: ["actions", index, "text"],
            message: `Bare "$${varName}" is treated as literal text. Use "{{$${varName}}}" to interpolate the declared variable.`,
            severity: "warning",
          });
        }
      }
    }
  });

  return {
    ok: errors.length === 0,
    value: config,
    errors,
    warnings,
  };
}

/**
 * Runs Layer 2 semantic checks across a bundle of configurations, including
 * duplicate `configuration.id` detection.
 */
export function validateBundle(configs: readonly Configuration[]): ValidationResult<readonly Configuration[]> {
  const errors: ValidationIssue[] = [];
  const warnings: ValidationIssue[] = [];
  const seenIds = new Set<string>();

  configs.forEach((config, index) => {
    if (seenIds.has(config.id)) {
      errors.push({
        path: ["configurations", index, "id"],
        message: `Duplicate configuration id "${config.id}".`,
        severity: "error",
      });
    } else {
      seenIds.add(config.id);
    }

    const itemResult = validateConfiguration(config);
    for (const issue of itemResult.errors) {
      errors.push({
        ...issue,
        path: ["configurations", index, ...issue.path],
      });
    }
    for (const issue of itemResult.warnings) {
      warnings.push({
        ...issue,
        path: ["configurations", index, ...issue.path],
      });
    }
  });

  return {
    ok: errors.length === 0,
    value: configs,
    errors,
    warnings,
  };
}

/** Runs Layer 2 semantic checks on a parsed `ConfigurationFile`. */
export function validateConfigurationFile(file: ConfigurationFile): ValidationResult<ConfigurationFile> {
  const result = validateBundle(file.configurations);
  return {
    ok: result.ok,
    value: file,
    errors: result.errors,
    warnings: result.warnings,
  };
}
