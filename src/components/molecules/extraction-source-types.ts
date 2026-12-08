import type { Extraction } from '../../schema';
import type { ExtractionSource } from './ExtractionRow';

/**
 * The stored extraction `type` for each source in the editor.
 * Hash is a URL component read (specs/02-extract/url/spec.md: `type: "url"`, `key: "hash"`);
 * the engine has no `hash` type.
 */
export const SOURCE_TYPES: Record<ExtractionSource, string> = {
  domain: 'domain',
  path: 'path',
  query: 'query_parameter',
  hash: 'url',
  localStorage: 'localStorage',
  sessionStorage: 'sessionStorage',
  cookie: 'cookie',
  meta: 'meta',
};

/** Save-blocking messages of an editable extraction row (specs/06-user-interface/spec.md, Stage 2). */
export const STORAGE_KEY_REQUIRED = 'Storage key is required.';
export const COOKIE_NAME_REQUIRED = 'Cookie name is required.';
export const META_NAME_REQUIRED = 'Meta name is required.';
export const PATTERN_INVALID = 'Pattern is not a valid regular expression.';

/** True for the web storage sources (Local Storage, Session Storage). */
export function isStorageSource(source: ExtractionSource): source is 'localStorage' | 'sessionStorage' {
  return source === 'localStorage' || source === 'sessionStorage';
}

/**
 * True for the sources that read one value by a required key and own the Pattern field
 * (cookie, storage and meta tag).
 */
export function isKeyedValueSource(
  source: ExtractionSource
): source is 'localStorage' | 'sessionStorage' | 'cookie' | 'meta' {
  return isStorageSource(source) || source === 'cookie' || source === 'meta';
}

/** True for the sources that also own the JSON Path field (cookie and storage, not meta tag). */
export function ownsJsonPath(source: ExtractionSource): source is 'localStorage' | 'sessionStorage' | 'cookie' {
  return isStorageSource(source) || source === 'cookie';
}

/**
 * The editor source for a stored extraction, or undefined when the Stage 2 editor
 * cannot edit it (URL regex capture, other URL components...).
 * Reads `type` before `source`, as the engine does. A legacy `type: "hash"` (saved
 * by older editor builds) maps to Hash, so the next save stores the spec form.
 */
export function editorSourceOf(e: Extraction): ExtractionSource | undefined {
  const kind = String(e.type || e.source || '').toLowerCase();
  switch (kind) {
    case '':
    case 'domain':
      return 'domain';
    case 'path':
      return 'path';
    case 'query':
    case 'query_parameter':
      return 'query';
    case 'hash':
      return 'hash';
    case 'localstorage':
      return 'localStorage';
    case 'sessionstorage':
      return 'sessionStorage';
    case 'cookie':
      return 'cookie';
    case 'meta': {
      // A metaAttribute that this version does not know (from a newer version) stays a
      // read-only row, so a save can never change which attribute the extraction reads.
      const { metaAttribute } = e as { metaAttribute?: unknown };
      return metaAttribute === undefined || metaAttribute === 'name' || metaAttribute === 'property'
        ? 'meta'
        : undefined;
    }
    case 'url': {
      const { key, pattern } = e as { key?: string; pattern?: string };
      // Exact match, as in the engine: any other spelling stays a read-only row.
      return key === 'hash' && !pattern ? 'hash' : undefined;
    }
    default:
      return undefined;
  }
}
