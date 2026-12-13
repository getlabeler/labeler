import { describe, expect, test } from 'bun:test';
import type { Extraction } from '../../schema';
import { SOURCE_TYPES, editorSourceOf } from './extraction-source-types';

describe('SOURCE_TYPES', () => {
  test('every editor source maps to a canonical v1 extraction type', () => {
    expect(SOURCE_TYPES).toEqual({
      domain: 'domain',
      path: 'url',
      query: 'query',
      hash: 'url',
      'local-storage': 'local-storage',
      'session-storage': 'session-storage',
      cookie: 'cookie',
      meta: 'meta',
      title: 'title',
    });
  });
});

describe('editorSourceOf', () => {
  test.each<[Extraction, string | undefined]>([
    [{ type: 'domain', part: 'tld', targetVariable: 'A' }, 'domain'],
    [{ type: 'domain', part: 'domain', targetVariable: 'A' }, 'domain'],
    [{ type: 'subdomain', index: 1, targetVariable: 'A' }, 'domain'],
    [{ type: 'subdomain', targetVariable: 'A' }, 'domain'],
    [{ type: 'url', part: 'hostname', targetVariable: 'A' }, 'domain'],
    [{ type: 'url', part: 'pathname', targetVariable: 'A' }, 'path'],
    [{ type: 'url', part: 'hash', targetVariable: 'A' }, 'hash'],
    [{ type: 'query', key: 'env', targetVariable: 'A' }, 'query'],
    [{ type: 'local-storage', key: 'k', targetVariable: 'A' }, 'local-storage'],
    [{ type: 'session-storage', key: 'k', targetVariable: 'A' }, 'session-storage'],
    [{ type: 'cookie', key: 'session', targetVariable: 'A' }, 'cookie'],
    [{ type: 'meta', key: 'user-login', targetVariable: 'A' }, 'meta'],
    [{ type: 'meta', key: 'og:site_name', attribute: 'property', targetVariable: 'A' }, 'meta'],
  ])('%j is editable as %s', (stored, expected) => {
    expect(editorSourceOf(stored)).toBe(expected as never);
  });

  test.each<Extraction>([
    { type: 'url', part: 'hash', capture: { pattern: '#(\\w+)' }, targetVariable: 'A' },
    { type: 'url', part: 'hostname', capture: { pattern: '^(\\w+)' }, targetVariable: 'A' },
    { type: 'url', part: 'href', targetVariable: 'A' },
    { type: 'url', part: 'port', targetVariable: 'A' },
    { type: 'meta', key: 'x', attribute: 'itemprop' as unknown as 'name', targetVariable: 'A' },
  ])('%j is not editable (kept read-only)', (stored) => {
    expect(editorSourceOf(stored)).toBeUndefined();
  });
});
