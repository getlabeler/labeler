import { describe, expect, it } from 'bun:test';
import React from 'react';
import { ExtractionRow, type ExtractionData } from './ExtractionRow';
import { buildExtractions, extractionRowErrors, rowsFromExtractions } from '../organisms/configuration-form';
import { extractionSchema } from '../../schema';

/** Finds the element with this data-testid in a rendered tree. */
function find(node: unknown, testId: string): React.ReactElement<Record<string, unknown>> | undefined {
  if (!node || typeof node !== 'object') return undefined;
  if (Array.isArray(node)) {
    for (const n of node) {
      const f = find(n, testId);
      if (f) return f;
    }
    return undefined;
  }
  const el = node as React.ReactElement<Record<string, unknown>>;
  if (el.props?.['data-testid'] === testId) return el;
  return find(el.props?.children, testId);
}

/**
 * Selects a new Source the way the user does and returns the row data that onChange gives.
 * ExtractionRow uses no hooks, so it can be called as a function to get its element tree.
 */
function selectSource(data: ExtractionData, source: string): ExtractionData {
  let next: ExtractionData | undefined;
  const tree = (ExtractionRow as (p: unknown) => React.ReactNode)({
    index: 0,
    data,
    onChange: (d: ExtractionData) => {
      next = d;
    },
    onRemove: () => {},
  });
  (find(tree, 'extraction-row-source-0')!.props.onChange as (e: unknown) => void)({ target: { value: source } });
  return next!;
}

describe('Changing the Source of a row (specs/06-user-interface/spec.md, Stage 2)', () => {
  it('does not save the old cookie JSON Path and Pattern on the new storage source', () => {
    const [row] = rowsFromExtractions([
      {
        id: 'e1',
        type: 'cookie',
        key: 'console-userInfo',
        jsonPath: 'arn',
        capture: { pattern: '::(\\d{12}):' },
        targetVariable: 'ACCOUNT_ID',
      },
    ]);
    const changed = { ...selectSource(row, 'local-storage'), storageKey: 'active_account' };
    expect(buildExtractions([changed])[0]).toEqual({
      id: 'e1',
      type: 'local-storage',
      key: 'active_account',
      targetVariable: 'ACCOUNT_ID',
    });
  });

  it('does not keep a hidden invalid Pattern that blocks save after a later Source change', () => {
    const [row] = rowsFromExtractions([
      { id: 'e1', type: 'cookie', key: 'c', capture: { pattern: '(' }, targetVariable: 'X' },
    ]);
    const asPath = selectSource(row, 'path');
    expect(asPath.pattern).toBeUndefined();
    const asStorage = { ...selectSource(asPath, 'local-storage'), storageKey: 'k' };
    expect(extractionRowErrors([asStorage])).toEqual({});
  });

  it('keeps the Storage Key between Local Storage and Session Storage', () => {
    const [row] = rowsFromExtractions([
      { id: 's1', type: 'local-storage', key: 'env', jsonPath: 'a.b', targetVariable: 'E' },
    ]);
    const changed = selectSource(row, 'session-storage');
    expect(changed.storageKey).toBe('env');
    expect(changed.jsonPath).toBeUndefined();
  });
});

describe('Stored form schemas reject an empty capture.pattern', () => {
  it('rejects an empty or whitespace-only capture.pattern and accepts a pattern with spaces in it', () => {
    expect(
      extractionSchema.safeParse({ type: 'cookie', key: 'k', capture: { pattern: '' }, targetVariable: 'T' }).success
    ).toBe(false);
    expect(
      extractionSchema.safeParse({
        type: 'local-storage',
        key: 'k',
        capture: { pattern: '   ' },
        targetVariable: 'T',
      }).success
    ).toBe(false);
    expect(
      extractionSchema.safeParse({
        type: 'cookie',
        key: 'k',
        capture: { pattern: ' (\\d+) ' },
        targetVariable: 'T',
      }).success
    ).toBe(true);
    expect(extractionSchema.safeParse({ type: 'cookie', key: 'k', targetVariable: 'T' }).success).toBe(true);
  });
});
