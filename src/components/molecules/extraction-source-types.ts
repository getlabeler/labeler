import type { Extraction } from '../../schema/configuration';
import type { ExtractionSource } from './ExtractionRow';

export type DomainLevel =
  | 'HOSTNAME'
  | 'TLD'
  | 'DOMAIN'
  | 'SUBDOMAIN_1'
  | 'SUBDOMAIN_2'
  | 'SUBDOMAIN_3'
  | 'SUBDOMAIN_N';

export const DOMAIN_LEVELS: readonly DomainLevel[] = [
  'HOSTNAME',
  'TLD',
  'DOMAIN',
  'SUBDOMAIN_1',
  'SUBDOMAIN_2',
  'SUBDOMAIN_3',
  'SUBDOMAIN_N',
];

export function isDomainLevel(value: unknown): value is DomainLevel {
  return typeof value === 'string' && (DOMAIN_LEVELS as readonly string[]).includes(value);
}

/**
 * The canonical v1 extraction `type` for each source in the editor.
 * Path and Hash are URL component reads (`{ type: "url", part: "pathname" | "hash" }`).
 */
export const SOURCE_TYPES: Record<ExtractionSource, Extraction['type']> = {
  domain: 'domain',
  path: 'url',
  query: 'query',
  hash: 'url',
  'local-storage': 'local-storage',
  'session-storage': 'session-storage',
  cookie: 'cookie',
  meta: 'meta',
  title: 'title',
};

/** Save-blocking messages of an editable extraction row (specs/06-user-interface/spec.md, Stage 2). */
export const STORAGE_KEY_REQUIRED = 'Storage key is required.';
export const COOKIE_NAME_REQUIRED = 'Cookie name is required.';
export const META_NAME_REQUIRED = 'Meta name is required.';
export const PATTERN_INVALID = 'Pattern is not a valid regular expression.';
export const VARIABLE_NAME_INVALID =
  'Variable name must start with a letter and use only letters, digits, and _.';

/** True for the web storage sources (Local Storage, Session Storage). */
export function isStorageSource(source: ExtractionSource): source is 'local-storage' | 'session-storage' {
  return source === 'local-storage' || source === 'session-storage';
}

/**
 * True for the sources that read one value by a required key and own the Pattern field
 * (cookie, storage and meta tag).
 */
export function isKeyedValueSource(
  source: ExtractionSource
): source is 'local-storage' | 'session-storage' | 'cookie' | 'meta' {
  return isStorageSource(source) || source === 'cookie' || source === 'meta';
}

/**
 * True for the sources that own the Pattern field (`capture.pattern`): the keyed sources and
 * the page title (specs/02-extract/title/spec.md rule 12).
 */
export function ownsPattern(source: ExtractionSource): boolean {
  return isKeyedValueSource(source) || source === 'title';
}

/** True for the sources that also own the JSON Path field (cookie and storage, not meta tag). */
export function ownsJsonPath(source: ExtractionSource): source is 'local-storage' | 'session-storage' | 'cookie' {
  return isStorageSource(source) || source === 'cookie';
}

/**
 * The editor source for a stored canonical v1 extraction, or undefined when the Stage 2 editor
 * cannot edit it (e.g. URL `href`/`port`, or URL extraction with custom `capture`).
 */
export function editorSourceOf(e: Extraction): ExtractionSource | undefined {
  switch (e.type) {
    case 'domain':
    case 'subdomain':
      return 'domain';
    case 'query':
      return 'query';
    case 'local-storage':
      return 'local-storage';
    case 'session-storage':
      return 'session-storage';
    case 'cookie':
      return 'cookie';
    case 'title':
      return 'title';
    case 'meta': {
      // An attribute that this version does not know stays read-only so save cannot overwrite it.
      const attr: unknown = e.attribute;
      return attr === undefined || attr === 'name' || attr === 'property' ? 'meta' : undefined;
    }
    case 'url': {
      if (e.capture) return undefined;
      if (e.part === 'hostname') return 'domain';
      if (e.part === 'pathname') return 'path';
      if (e.part === 'hash') return 'hash';
      return undefined;
    }
    default:
      return undefined;
  }
}
