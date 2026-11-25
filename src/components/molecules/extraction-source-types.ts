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
};

/** True for the web storage sources (Local Storage, Session Storage). */
export function isStorageSource(source: ExtractionSource): source is 'localStorage' | 'sessionStorage' {
  return source === 'localStorage' || source === 'sessionStorage';
}

/**
 * The editor source for a stored extraction, or undefined when the Stage 2 editor
 * cannot edit it (cookie, URL regex capture, other URL components...).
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
    case 'url': {
      const { key, pattern } = e as { key?: string; pattern?: string };
      // Exact match, as in the engine: any other spelling stays a read-only row.
      return key === 'hash' && !pattern ? 'hash' : undefined;
    }
    default:
      return undefined;
  }
}
