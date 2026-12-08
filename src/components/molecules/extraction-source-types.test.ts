import { describe, expect, test } from 'bun:test';
import type { Extraction } from '../../schema';
import { SOURCE_TYPES, editorSourceOf } from './extraction-source-types';

describe('SOURCE_TYPES', () => {
  test('every editor source maps to a type the engine knows (Hash is a URL component)', () => {
    expect(SOURCE_TYPES).toEqual({
      domain: 'domain',
      path: 'path',
      query: 'query_parameter',
      hash: 'url',
      localStorage: 'localStorage',
      sessionStorage: 'sessionStorage',
      cookie: 'cookie',
      meta: 'meta',
    });
  });
});

describe('editorSourceOf', () => {
  test.each<[Extraction, string | undefined]>([
    [{ targetVariable: 'A' }, 'domain'],
    [{ type: 'domain', sourceVariable: 'TLD', targetVariable: 'A' }, 'domain'],
    [{ type: 'path', targetVariable: 'A' }, 'path'],
    [{ type: 'query_parameter', paramKey: 'env', targetVariable: 'A' }, 'query'],
    [{ source: 'query', key: 'env', targetVariable: 'A' }, 'query'],
    [{ type: 'url', key: 'hash', targetVariable: 'A' }, 'hash'],
    [{ source: 'url', key: 'hash', targetVariable: 'A' }, 'hash'],
    // Legacy rows saved by older editor builds.
    [{ type: 'hash', targetVariable: 'A' }, 'hash'],
    [{ source: 'hash', targetVariable: 'A' }, 'hash'],
    // Storage: any casing of type, and the legacy source field.
    [{ type: 'localStorage', key: 'k', targetVariable: 'A' }, 'localStorage'],
    [{ type: 'LocalStorage', key: 'k', targetVariable: 'A' }, 'localStorage'],
    [{ source: 'localStorage', key: 'k', targetVariable: 'A' }, 'localStorage'],
    [{ type: 'sessionStorage', key: 'k', targetVariable: 'A' }, 'sessionStorage'],
    [{ source: 'SESSIONSTORAGE', key: 'k', targetVariable: 'A' }, 'sessionStorage'],
    // Cookie: any casing of type, and the legacy source field.
    [{ type: 'cookie', key: 'session', targetVariable: 'A' }, 'cookie'],
    [{ type: 'Cookie', key: 'session', targetVariable: 'A' }, 'cookie'],
    [{ source: 'cookie', key: 'session', targetVariable: 'A' }, 'cookie'],
  ])('%j is editable as %s', (stored, expected) => {
    expect(editorSourceOf(stored)).toBe(expected as never);
  });

  test.each<Extraction>([
    { type: 'url', key: 'hash', pattern: '#(\\w+)', targetVariable: 'A' },
    { type: 'url', key: 'hostname', targetVariable: 'A' },
    // The engine reads only the exact key "hash"; other spellings are kept unchanged.
    { type: 'url', key: 'HASH', targetVariable: 'A' },
    { type: 'url', key: 'hash ', targetVariable: 'A' },
    { type: 'url', targetVariable: 'A' },
  ])('%j is not editable (kept read-only)', (stored) => {
    expect(editorSourceOf(stored)).toBeUndefined();
  });

  test('type wins over source, as in the engine', () => {
    expect(editorSourceOf({ type: 'cookie', source: 'domain', key: 'k', targetVariable: 'A' })).toBe('cookie');
    expect(editorSourceOf({ type: 'url', source: 'cookie', key: 'href', pattern: 'x', targetVariable: 'A' })).toBeUndefined();
    expect(editorSourceOf({ type: 'path', source: 'domain', targetVariable: 'A' })).toBe('path');
  });
});
