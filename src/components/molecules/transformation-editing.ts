import type { Transformation, TransformationOperation } from '../../schema/configuration';
import { transformationSchema } from '../../schema/configuration';
import { findDuplicateRegexFlag, TRANSFORMATION_DEFAULTS, VARIABLE_NAME_RE } from '../../schema/values';
import { compilePattern } from '../../engine/regex';

/**
 * Pure helpers for the Stage 3 transformation editor
 * (specs/06-user-interface/spec.md "Stage 3: Transformations").
 * No React, no chrome.*, no DOM.
 */

/** A step while it is being edited. The source may still be empty. */
export type DraftStep = Transformation;

export interface OperationOption {
  value: TransformationOperation;
  label: string;
}

/**
 * Operations that have an editor form. An operation that is not listed is shown
 * read-only and kept unchanged on save. Later tickets add their operations here.
 */
export const EDITABLE_OPERATIONS: readonly OperationOption[] = [
  { value: 'to-upper', label: 'Uppercase (to-upper)' },
  { value: 'to-lower', label: 'Lowercase (to-lower)' },
  { value: 'capitalize', label: 'Capitalize' },
  { value: 'trim', label: 'Trim whitespace' },
  { value: 'split-take', label: 'Split and take segments' },
  { value: 'slice', label: 'Slice characters' },
  { value: 'truncate', label: 'Truncate' },
  { value: 'replace', label: 'Replace first (literal)' },
  { value: 'replace-all', label: 'Replace all (literal)' },
  { value: 'regex-replace', label: 'Regex replace' },
  { value: 'url-decode', label: 'URL decode' },
  { value: 'base64-decode', label: 'Base64 decode (also JWT parts)' },
  { value: 'lookup', label: 'Lookup table' },
  { value: 'coalesce', label: 'Coalesce (fallback variables)' },
];

export function isEditableOperation(operation: string): boolean {
  return EDITABLE_OPERATIONS.some((o) => o.value === operation);
}

export function operationLabel(operation: string): string {
  return EDITABLE_OPERATIONS.find((o) => o.value === operation)?.label ?? operation;
}

/** Removes one leading `$`. Variable names are stored bare. */
export const bareName = (name: string): string => (name.startsWith('$') ? name.slice(1) : name);

let counter = 0;
/** A step id that is unique in practice and stable across edits and reorders. */
export function newStepId(now: number = Date.now()): string {
  counter = (counter + 1) % 1_000_000;
  return `t-${now.toString(36)}-${counter.toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

/**
 * Variables that exist before the step at `index`: the extraction targets, then the
 * target of every earlier step. A step that changes its source in place adds no new
 * name, so a step with an unknown source never makes that name available.
 */
export function availableVariables(
  extractionVariables: readonly string[],
  steps: readonly DraftStep[],
  index: number
): string[] {
  const names: string[] = [];
  const add = (name: string | undefined) => {
    const bare = name ? bareName(name.trim()) : '';
    if (bare && VARIABLE_NAME_RE.test(bare) && !names.includes(bare)) names.push(bare);
  };
  extractionVariables.forEach(add);
  steps.slice(0, Math.max(0, index)).forEach((s) => add(s.targetVariable));
  return names;
}

/** A new step at the end of the list. Its source is the last available variable. */
export function createStep(extractionVariables: readonly string[], steps: readonly DraftStep[]): DraftStep {
  const available = availableVariables(extractionVariables, steps, steps.length);
  return {
    id: newStepId(),
    operation: 'to-upper',
    sourceVariable: available[available.length - 1] ?? '',
  } as DraftStep;
}

/** Required parameters that a new step of an operation starts with, so it is valid at once. */
const REQUIRED_PARAMS: Partial<Record<TransformationOperation, Record<string, unknown>>> = {
  replace: { search: '' },
  'replace-all': { search: '' },
  'regex-replace': { pattern: '' },
  lookup: { map: {} },
  coalesce: { others: [''] },
};

/** Changes the operation, drops every parameter of the old operation and seeds required ones. */
export function changeOperation(step: DraftStep, operation: TransformationOperation): DraftStep {
  const next: Record<string, unknown> = { id: step.id, operation, sourceVariable: step.sourceVariable };
  if (step.targetVariable) next.targetVariable = step.targetVariable;
  Object.assign(next, REQUIRED_PARAMS[operation] ?? {});
  return next as DraftStep;
}

/** Sets or clears the target. An empty input means "change the source in place". */
export function changeTarget(step: DraftStep, value: string): DraftStep {
  const next: Record<string, unknown> = { ...step };
  delete next.targetVariable;
  const bare = bareName(value.trim());
  if (bare) next.targetVariable = bare;
  return next as DraftStep;
}

/**
 * One error message per invalid step, keyed by step id. An empty object means the
 * list can be saved.
 */
export function validateSteps(
  extractionVariables: readonly string[],
  steps: readonly DraftStep[]
): Record<string, string> {
  const errors: Record<string, string> = {};
  const seen = new Set<string>();
  steps.forEach((step, index) => {
    if (seen.has(step.id)) {
      errors[step.id] = 'This step has the same id as another step.';
      return;
    }
    seen.add(step.id);
    if (!step.sourceVariable) {
      errors[step.id] = 'Select a source variable.';
      return;
    }
    const available = availableVariables(extractionVariables, steps, index);
    if (!available.includes(step.sourceVariable)) {
      errors[step.id] = `$${step.sourceVariable} does not exist at this position.`;
      return;
    }
    if (step.targetVariable !== undefined && !VARIABLE_NAME_RE.test(step.targetVariable)) {
      errors[step.id] = 'The target name must start with a letter and use only letters, digits and _.';
      return;
    }
    if (step.operation === 'coalesce') {
      if (!step.others || step.others.length === 0 || step.others.some((v) => !v)) {
        errors[step.id] = 'Select at least one fallback variable.';
        return;
      }
      const missing = step.others.find((v) => !available.includes(v));
      if (missing) {
        errors[step.id] = `$${missing} does not exist at this position.`;
        return;
      }
    }
    const parsed = transformationSchema.safeParse(step);
    if (!parsed.success) {
      errors[step.id] = parsed.error.issues[0]?.message ?? 'This step is not valid.';
      return;
    }
    if (step.operation === 'regex-replace') {
      const flags = step.flags ?? TRANSFORMATION_DEFAULTS.regexReplace.flags;
      const duplicateFlag = findDuplicateRegexFlag(flags);
      if (duplicateFlag !== undefined) {
        errors[step.id] = `Duplicate regex flag "${duplicateFlag}" in flags "${flags}".`;
        return;
      }
      const compiled = compilePattern(step.pattern, flags);
      if (!compiled.ok) errors[step.id] = `Invalid regular expression: ${compiled.reason}`;
    }
  });
  return errors;
}

/** Moves one step, as the Reorderable List reports it. */
export function moveStep(steps: readonly DraftStep[], from: number, to: number): DraftStep[] {
  const next = [...steps];
  const [moved] = next.splice(from, 1);
  if (moved) next.splice(to, 0, moved);
  return next;
}

export interface LookupRow {
  key: string;
  value: string;
}

/** The map that a list of rows saves: for an exact duplicate key, only the first row is kept. */
export function rowsToMap(rows: readonly LookupRow[]): { map: Record<string, string>; duplicates: string[] } {
  // Track keys in a Set and build the object from entries: assigning "__proto__" on a
  // plain object would set its prototype instead of storing a key.
  const seen = new Set<string>();
  const entries: [string, string][] = [];
  const duplicates: string[] = [];
  for (const row of rows) {
    if (seen.has(row.key)) {
      if (!duplicates.includes(row.key)) duplicates.push(row.key);
      continue;
    }
    seen.add(row.key);
    entries.push([row.key, row.value]);
  }
  return { map: Object.fromEntries(entries), duplicates };
}

/**
 * The index of the first row whose key matches `value` with the lookup key rules
 * (specs/03-transform/lookup-table/spec.md rule 2): case-insensitive unless
 * `caseSensitive`, no trimming. That row is the one the lookup uses. -1 when none matches.
 */
export function findLookupRow(rows: readonly LookupRow[], value: string, caseSensitive: boolean): number {
  if (caseSensitive) return rows.findIndex((row) => row.key === value);
  const wanted = value.toLowerCase();
  return rows.findIndex((row) => row.key.toLowerCase() === wanted);
}
