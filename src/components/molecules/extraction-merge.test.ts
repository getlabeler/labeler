import { describe, expect, test } from 'bun:test';
import type { Extraction } from '../../schema/configuration';
import { mergeStoredExtraction } from './extraction-merge';

describe('mergeStoredExtraction', () => {
  test('a new row (nothing stored) gives the built extraction without undefined fields', () => {
    const merged = mergeStoredExtraction(undefined, { type: 'path', targetVariable: 'P', defaultValue: undefined });
    expect(merged).toEqual({ type: 'path', targetVariable: 'P' });
    expect('defaultValue' in merged).toBe(false);
  });

  test('same kind keeps id, pattern, captureIndex and other stored fields', () => {
    const stored: Extraction = {
      id: 'ext-env',
      type: 'query_parameter',
      paramKey: 'env',
      pattern: '^(\\w+)',
      captureIndex: 1,
      jsonPath: 'a.b',
      targetVariable: 'ENV',
      defaultValue: 'none',
    };
    const built: Extraction = { type: 'query_parameter', paramKey: 'stage', targetVariable: 'STAGE', defaultValue: 'none' };
    expect(mergeStoredExtraction(stored, built)).toEqual({
      id: 'ext-env',
      type: 'query_parameter',
      paramKey: 'stage',
      pattern: '^(\\w+)',
      captureIndex: 1,
      jsonPath: 'a.b',
      targetVariable: 'STAGE',
      defaultValue: 'none',
    });
  });

  test('a cleared form field is removed, never stored as an empty string', () => {
    const stored: Extraction = { id: 'x', type: 'path', targetVariable: 'P', defaultValue: 'root' };
    const merged = mergeStoredExtraction(stored, { type: 'path', targetVariable: 'P', defaultValue: undefined });
    expect(merged).toEqual({ id: 'x', type: 'path', targetVariable: 'P' });
    expect('defaultValue' in merged).toBe(false);
  });

  test('legacy spellings the form reads are replaced by the canonical fields', () => {
    const stored: Extraction = { id: 'q', source: 'query', key: 'env', variable: '$ENV', targetVariable: 'ENV' };
    expect(mergeStoredExtraction(stored, { type: 'query_parameter', paramKey: 'env', targetVariable: 'ENV' })).toEqual({
      id: 'q',
      type: 'query_parameter',
      paramKey: 'env',
      targetVariable: 'ENV',
    });
  });

  test('domain: a stale subdomainIndex is dropped when the level is no longer SUBDOMAIN_N', () => {
    const stored: Extraction = {
      id: 'd',
      type: 'domain',
      sourceVariable: 'SUBDOMAIN_N',
      subdomainIndex: 2,
      targetVariable: 'SUB',
    };
    expect(mergeStoredExtraction(stored, { type: 'domain', sourceVariable: 'TLD', targetVariable: 'SUB' })).toEqual({
      id: 'd',
      type: 'domain',
      sourceVariable: 'TLD',
      targetVariable: 'SUB',
    });
  });

  test('a changed kind keeps only the id', () => {
    const stored: Extraction = { id: 'e', type: 'query_parameter', paramKey: 'env', pattern: 'x', captureIndex: 1, targetVariable: 'E' };
    expect(mergeStoredExtraction(stored, { type: 'path', targetVariable: 'E' })).toEqual({ id: 'e', type: 'path', targetVariable: 'E' });
    const noId: Extraction = { type: 'query_parameter', paramKey: 'env', pattern: 'x', targetVariable: 'E' };
    expect(mergeStoredExtraction(noId, { type: 'path', targetVariable: 'E' })).toEqual({ type: 'path', targetVariable: 'E' });
  });

  test('query and query_parameter (and a missing type and domain) count as the same kind', () => {
    expect(
      mergeStoredExtraction({ id: 'q', type: 'query', paramKey: 'a', pattern: 'p', targetVariable: 'A' }, {
        type: 'query_parameter',
        paramKey: 'a',
        targetVariable: 'A',
      })
    ).toEqual({ id: 'q', type: 'query_parameter', paramKey: 'a', pattern: 'p', targetVariable: 'A' });
    expect(
      mergeStoredExtraction({ id: 'd', targetVariable: 'H', sourceVariable: 'HOSTNAME' }, {
        type: 'domain',
        sourceVariable: 'HOSTNAME',
        targetVariable: 'H',
      })
    ).toEqual({ id: 'd', type: 'domain', sourceVariable: 'HOSTNAME', targetVariable: 'H' });
  });

  test('cookie and storage rows own jsonPath and pattern: cleared fields are removed', () => {
    for (const type of ['cookie', 'localStorage', 'sessionStorage']) {
      const stored: Extraction = { id: 'c', type, key: 'k', jsonPath: 'a', pattern: '(x)', targetVariable: 'C' };
      const merged = mergeStoredExtraction(stored, { type, key: 'k', targetVariable: 'C' });
      expect(merged).toEqual({ id: 'c', type, key: 'k', targetVariable: 'C' });
    }
  });

  test('a cookie row preserves captureIndex and captureName when pattern is unchanged', () => {
    const stored: Extraction = {
      id: 'c',
      source: 'cookie',
      key: 'k',
      pattern: '^(?<env>\\w+):(\\w+)$',
      captureIndex: 2,
      captureName: 'env',
      targetVariable: 'C',
    };
    expect(
      mergeStoredExtraction(stored, {
        type: 'cookie',
        key: 'k',
        pattern: '^(?<env>\\w+):(\\w+)$',
        targetVariable: 'C2',
      })
    ).toEqual({
      id: 'c',
      type: 'cookie',
      key: 'k',
      pattern: '^(?<env>\\w+):(\\w+)$',
      captureIndex: 2,
      captureName: 'env',
      targetVariable: 'C2',
    });
  });

  test('changing or clearing pattern on cookie/storage/meta rows drops stale captureIndex and captureName', () => {
    for (const type of ['cookie', 'localStorage', 'sessionStorage', 'meta']) {
      const stored: Extraction = {
        id: 'c',
        type,
        key: 'k',
        pattern: '^(?<env>\\w+):(\\w+)$',
        captureIndex: 2,
        captureName: 'env',
        targetVariable: 'C',
      };
      expect(mergeStoredExtraction(stored, { type, key: 'k', pattern: '^(\\w+)$', targetVariable: 'C' })).toEqual({
        id: 'c',
        type,
        key: 'k',
        pattern: '^(\\w+)$',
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

  test('does not change its inputs', () => {
    const stored: Extraction = { id: 'x', type: 'path', targetVariable: 'P', defaultValue: 'root' };
    const built: Extraction = { type: 'path', targetVariable: 'Q', defaultValue: undefined };
    const storedCopy = structuredClone(stored);
    mergeStoredExtraction(stored, built);
    expect(stored).toEqual(storedCopy);
    expect(Object.keys(built)).toContain('defaultValue');
  });
});
