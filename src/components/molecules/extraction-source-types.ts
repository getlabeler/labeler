import type { ExtractionSource } from './ExtractionRow';

/** The stored extraction `type` for each source in the editor. */
export const SOURCE_TYPES: Record<ExtractionSource, string> = {
  domain: 'domain',
  path: 'path',
  query: 'query_parameter',
  hash: 'hash',
};
