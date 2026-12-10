import type { Extraction } from '../../schema/configuration';

/**
 * Fields that the Stage 2 form owns for the kinds it can edit (domain, path, query, hash, storage, cookie, meta),
 * including the legacy spellings it reads (`source`, `variable`, `subdomainLevel`, `key`).
 * Save always writes these from the form; every other stored field is kept.
 */
const FORM_OWNED_FIELDS = [
  'type',
  'source',
  'variable',
  'sourceVariable',
  'subdomainIndex',
  'subdomainLevel',
  'paramKey',
  'key',
  'targetVariable',
  'defaultValue',
] as const;

/**
 * Cookie, storage and meta rows also own the Pattern field, and cookie and storage rows the JSON Path
 * field (specs/06-user-interface/spec.md, Stage 2). For other kinds a stored `pattern` is kept, because
 * the form has no field for it. A meta row has no JSON Path field, so a stored `jsonPath` is kept.
 */
const PATTERN_KINDS = new Set(['localstorage', 'sessionstorage', 'cookie', 'meta']);
const JSON_PATH_KINDS = new Set(['localstorage', 'sessionstorage', 'cookie']);

/** The extraction kind as the engine reads it (`type` before `source`), with aliases folded. */
function kindOf(e: Extraction): string {
  const kind = String(e.type || e.source || '').toLowerCase();
  if (kind === '') return 'domain';
  if (kind === 'query') return 'query_parameter';
  return kind;
}

/**
 * Merges an extraction built from the form into the stored extraction it came from.
 * - No stored extraction (a new row): the built extraction.
 * - Same kind: the stored extraction without the form-owned fields, plus the built fields.
 *   So `id`, `pattern`, `captureIndex` and other stored fields survive a save.
 * - Different kind (the user changed the source): only the stored `id` is kept, because
 *   fields such as `pattern` would change what the new kind extracts.
 * Built fields that are undefined are left out, so a cleared value is missing, never "".
 * Pure: never changes its inputs.
 */
export function mergeStoredExtraction(stored: Extraction | undefined, built: Extraction): Extraction {
  const builtFields = Object.fromEntries(Object.entries(built).filter(([, v]) => v !== undefined));
  if (!stored) return builtFields as Extraction;

  let base: Record<string, unknown>;
  if (kindOf(stored) === kindOf(built)) {
    base = { ...stored };
    for (const field of FORM_OWNED_FIELDS) delete base[field];
    if (JSON_PATH_KINDS.has(kindOf(stored))) delete base.jsonPath;
    if (PATTERN_KINDS.has(kindOf(stored))) {
      delete base.pattern;
      // Drop stale capture selectors when the user edits or clears the pattern in the form,
      // while keeping them untouched on an unchanged save (specs/06-user-interface/spec.md, Stage 2).
      if ((stored as { pattern?: unknown }).pattern !== builtFields.pattern) {
        delete base.captureIndex;
        delete base.captureName;
      }
    }
    // Match On belongs to meta rows only; on other kinds a stored `metaAttribute` is kept.
    if (kindOf(stored) === 'meta') delete base.metaAttribute;
  } else {
    base = stored.id !== undefined ? { id: stored.id } : {};
  }
  return { ...base, ...builtFields } as Extraction;
}
