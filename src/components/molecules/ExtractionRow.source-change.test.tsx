import { describe, expect, it } from 'bun:test';
import React from 'react';
import { ExtractionRow, type ExtractionData } from './ExtractionRow';
import { buildExtractions, extractionRowErrors, rowsFromExtractions } from '../organisms/configuration-form';
import { cookieExtractionSchema, storageExtractionSchema } from '../../schema';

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
      { id: 'e1', type: 'cookie', key: 'console-userInfo', jsonPath: 'arn', pattern: '::(\\d{12}):', targetVariable: 'ACCOUNT_ID' },
    ]);
    const changed = { ...selectSource(row, 'localStorage'), storageKey: 'active_account' };
    expect(buildExtractions([changed])[0]).toEqual({
      id: 'e1',
      type: 'localStorage',
      key: 'active_account',
      targetVariable: 'ACCOUNT_ID',
    });
  });

  it('does not keep a hidden invalid Pattern that blocks save after a later Source change', () => {
    const [row] = rowsFromExtractions([{ id: 'e1', type: 'cookie', key: 'c', pattern: '(', targetVariable: 'X' }]);
    const asPath = selectSource(row, 'path');
    expect(asPath.pattern).toBeUndefined();
    const asStorage = { ...selectSource(asPath, 'localStorage'), storageKey: 'k' };
    expect(extractionRowErrors([asStorage])).toEqual({});
  });

  it('keeps the Storage Key between Local Storage and Session Storage', () => {
    const [row] = rowsFromExtractions([{ type: 'localStorage', key: 'env', jsonPath: 'a.b', targetVariable: 'E' }]);
    const changed = selectSource(row, 'sessionStorage');
    expect(changed.storageKey).toBe('env');
    expect(changed.jsonPath).toBeUndefined();
  });
});

describe('Stored form schemas reject an empty Pattern', () => {
  it('rejects an empty or whitespace-only pattern and accepts a pattern with spaces in it', () => {
    expect(cookieExtractionSchema.safeParse({ type: 'cookie', key: 'k', pattern: '', targetVariable: 'T' }).success).toBe(false);
    expect(
      storageExtractionSchema.safeParse({ type: 'localStorage', key: 'k', pattern: '   ', targetVariable: 'T' }).success
    ).toBe(false);
    expect(cookieExtractionSchema.safeParse({ type: 'cookie', key: 'k', pattern: ' (\\d+) ', targetVariable: 'T' }).success).toBe(true);
    expect(cookieExtractionSchema.safeParse({ type: 'cookie', key: 'k', targetVariable: 'T' }).success).toBe(true);
  });
});
