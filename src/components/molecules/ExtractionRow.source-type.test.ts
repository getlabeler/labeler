import { describe, expect, it } from 'bun:test';
import { SOURCE_TYPES } from './extraction-source-types';

describe('ExtractionRow source change', () => {
  it('maps every editor source to the extraction type that the save step stores', () => {
    expect(SOURCE_TYPES).toEqual({ domain: 'domain', path: 'path', query: 'query_parameter', hash: 'hash' });
  });
});
