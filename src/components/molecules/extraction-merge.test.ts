import { describe, expect, test } from 'bun:test';
import type { Extraction } from '../../schema/configuration';
import { mergeStoredExtraction } from './extraction-merge';

describe('mergeStoredExtraction', () => {
  test('a new row (nothing stored) gives the built extraction without undefined fields', () => {
    const merged = mergeStoredExtraction(undefined, {
      type: 'url',
      part: 'pathname',
      targetVariable: 'P',
      defaultValue: undefined,
    });
    expect(merged).toEqual({ type: 'url', part: 'pathname', targetVariable: 'P' });
    expect('defaultValue' in merged).toBe(false);
  });

  test('same kind keeps id and non-owned stored fields (e.g. capture on query)', () => {
    const stored: Extraction = {
      id: 'ext-env',
      type: 'query',
      key: 'env',
      capture: { pattern: '^(\\w+)', group: 1 },
      targetVariable: 'ENV',
      defaultValue: 'none',
    };
    const built: Extraction = { type: 'query', key: 'stage', targetVariable: 'STAGE', defaultValue: 'none' };
    expect(mergeStoredExtraction(stored, built)).toEqual({
      id: 'ext-env',
      type: 'query',
      key: 'stage',
      capture: { pattern: '^(\\w+)', group: 1 },
      targetVariable: 'STAGE',
      defaultValue: 'none',
    });
  });

  test('a cleared form field is removed, never stored as an empty string', () => {
    const stored: Extraction = { id: 'x', type: 'url', part: 'pathname', targetVariable: 'P', defaultValue: 'root' };
    const merged = mergeStoredExtraction(stored, {
      type: 'url',
      part: 'pathname',
      targetVariable: 'P',
      defaultValue: undefined,
    });
    expect(merged).toEqual({ id: 'x', type: 'url', part: 'pathname', targetVariable: 'P' });
    expect('defaultValue' in merged).toBe(false);
  });

  test('a changed kind (or changed url part) keeps only the id', () => {
    const stored: Extraction = {
      id: 'e',
      type: 'query',
      key: 'env',
      capture: { pattern: 'x', group: 1 },
      targetVariable: 'E',
    };
    expect(mergeStoredExtraction(stored, { type: 'url', part: 'pathname', targetVariable: 'E' })).toEqual({
      id: 'e',
      type: 'url',
      part: 'pathname',
      targetVariable: 'E',
    });

    const noId: Extraction = { type: 'query', key: 'env', capture: { pattern: 'x' }, targetVariable: 'E' };
    expect(mergeStoredExtraction(noId, { type: 'url', part: 'pathname', targetVariable: 'E' })).toEqual({
      type: 'url',
      part: 'pathname',
      targetVariable: 'E',
    });

    const pathStored: Extraction = {
      id: 'u1',
      type: 'url',
      part: 'pathname',
      capture: { pattern: '/(\\w+)' },
      targetVariable: 'U',
    };
    expect(mergeStoredExtraction(pathStored, { type: 'url', part: 'hash', targetVariable: 'U' })).toEqual({
      id: 'u1',
      type: 'url',
      part: 'hash',
      targetVariable: 'U',
    });
  });

  test('cookie and storage rows own jsonPath and capture: cleared fields are removed', () => {
    for (const type of ['cookie', 'local-storage', 'session-storage'] as const) {
      const stored: Extraction = {
        id: 'c',
        type,
        key: 'k',
        jsonPath: 'a',
        capture: { pattern: '(x)' },
        targetVariable: 'C',
      };
      const merged = mergeStoredExtraction(stored, { type, key: 'k', targetVariable: 'C' });
      expect(merged).toEqual({ id: 'c', type, key: 'k', targetVariable: 'C' });
    }
  });

  test('a cookie/storage/meta row preserves capture.group when capture.pattern is unchanged', () => {
    for (const type of ['cookie', 'local-storage', 'session-storage', 'meta'] as const) {
      const stored: Extraction = {
        id: 'c',
        type,
        key: 'k',
        capture: { pattern: '^(?<env>\\w+):(\\w+)$', group: 'env' },
        targetVariable: 'C',
      };
      expect(
        mergeStoredExtraction(stored, {
          type,
          key: 'k',
          capture: { pattern: '^(?<env>\\w+):(\\w+)$' },
          targetVariable: 'C2',
        })
      ).toEqual({
        id: 'c',
        type,
        key: 'k',
        capture: { pattern: '^(?<env>\\w+):(\\w+)$', group: 'env' },
        targetVariable: 'C2',
      });
    }
  });

  test('changing or clearing pattern on cookie/storage/meta rows drops stale capture.group', () => {
    for (const type of ['cookie', 'local-storage', 'session-storage', 'meta'] as const) {
      const stored: Extraction = {
        id: 'c',
        type,
        key: 'k',
        capture: { pattern: '^(?<env>\\w+):(\\w+)$', group: 2 },
        targetVariable: 'C',
      };
      expect(
        mergeStoredExtraction(stored, { type, key: 'k', capture: { pattern: '^(\\w+)$' }, targetVariable: 'C' })
      ).toEqual({
        id: 'c',
        type,
        key: 'k',
        capture: { pattern: '^(\\w+)$' },
        targetVariable: 'C',
      });
      expect(mergeStoredExtraction(stored, { type, key: 'k', targetVariable: 'C' })).toEqual({
        id: 'c',
        type,
        key: 'k',
        targetVariable: 'C',
      });
    }
  });

  test('meta rows preserve stored jsonPath on unchanged save', () => {
    const stored: Extraction = {
      id: 'm',
      type: 'meta',
      key: 'session',
      jsonPath: 'user.role',
      targetVariable: 'ROLE',
    };
    expect(mergeStoredExtraction(stored, { type: 'meta', key: 'session', targetVariable: 'ROLE' })).toEqual(stored);
  });

  test('does not mutate its inputs', () => {
    const stored: Extraction = { id: 'x', type: 'url', part: 'pathname', targetVariable: 'P', defaultValue: 'root' };
    const built: Extraction = { type: 'url', part: 'pathname', targetVariable: 'Q', defaultValue: undefined };
    const storedCopy = structuredClone(stored);
    mergeStoredExtraction(stored, built);
    expect(stored).toEqual(storedCopy);
    expect(Object.keys(built)).toContain('defaultValue');
  });
});
