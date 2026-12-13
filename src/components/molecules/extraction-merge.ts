import type { Extraction, RegexCapture } from '../../schema/configuration';

/**
 * Fields that the Stage 2 form owns for editable canonical v1 extractions.
 * Save always writes these from the form; other stored fields (such as `id`,
 * `capture` on non-keyed rows, or `jsonPath` on meta rows) are preserved.
 */
const FORM_OWNED_FIELDS = ['type', 'part', 'index', 'key', 'targetVariable', 'defaultValue'] as const;

/**
 * Cookie, storage and meta rows also own `capture` (via the Pattern field),
 * and cookie/storage rows own `jsonPath`. A meta row has no JSON Path field,
 * so a stored `jsonPath` on a meta extraction survives an unchanged save.
 */
const CAPTURE_OWNED_TYPES = new Set<Extraction['type']>(['local-storage', 'session-storage', 'cookie', 'meta', 'title']);
const JSON_PATH_OWNED_TYPES = new Set<Extraction['type']>(['local-storage', 'session-storage', 'cookie']);

/** True when two extractions belong to the same editable variant (URL parts distinguish Path/Hash/Hostname). */
function isSameExtractionKind(a: Extraction, b: Extraction): boolean {
  if (a.type !== b.type) return false;
  if (a.type === 'url' && b.type === 'url') return a.part === b.part;
  return true;
}

/**
 * Merges an extraction built from the form into the stored extraction it came from.
 * - No stored extraction (a new row): the built extraction without undefined fields.
 * - Same kind: starts from `stored`, replaces form-owned fields with `built`, preserves
 *   `id` and non-owned fields (e.g. `jsonPath` on `meta`, `capture` on non-keyed rows).
 *   For keyed rows (`cookie`, `local-storage`, `session-storage`, `meta`), preserves
 *   `capture.group` when `capture.pattern` is unchanged and drops `capture.group` when
 *   the pattern is changed or cleared.
 * - Different kind (the user changed Source or switched between domain/subdomain/url):
 *   keeps only `id` from `stored` so fields from the old kind never leak into strict v1 objects.
 * Built fields that are undefined are omitted so cleared optional fields are never stored as "".
 * Pure: never mutates its inputs.
 */
export function mergeStoredExtraction(stored: Extraction | undefined, built: Extraction): Extraction {
  const builtFields: Record<string, unknown> = Object.fromEntries(
    Object.entries(built).filter(([, v]) => v !== undefined)
  );
  if (!stored) return builtFields as Extraction;

  let base: Record<string, unknown>;
  if (isSameExtractionKind(stored, built)) {
    base = { ...stored };
    for (const field of FORM_OWNED_FIELDS) delete base[field];
    if (JSON_PATH_OWNED_TYPES.has(stored.type)) delete base.jsonPath;
    if (stored.type === 'meta') delete base.attribute;
    if (CAPTURE_OWNED_TYPES.has(stored.type)) {
      delete base.capture;
      const builtCapture = builtFields.capture as RegexCapture | undefined;
      if (
        builtCapture &&
        stored.capture &&
        stored.capture.pattern === builtCapture.pattern &&
        stored.capture.group !== undefined
      ) {
        builtFields.capture = { pattern: builtCapture.pattern, group: stored.capture.group };
      }
    }
  } else {
    base = stored.id !== undefined ? { id: stored.id } : {};
  }

  return { ...base, ...builtFields } as Extraction;
}
