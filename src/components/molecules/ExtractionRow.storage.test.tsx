import { describe, expect, it, mock } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { ExtractionRow } from './ExtractionRow';

describe('ExtractionRow with a storage source', () => {
  it('shows Storage Key and JSON Path, and hides the URL fields', () => {
    const html = renderToStaticMarkup(
      <ExtractionRow
        index={1}
        data={{ source: 'session-storage', storageKey: 'active_role', jsonPath: 'user.roles[0]', targetVariable: 'ROLE' }}
        onChange={mock()}
        onRemove={mock()}
      />
    );
    expect(html).toContain('data-testid="extraction-row-storageKey-1"');
    expect(html).toContain('value="active_role"');
    expect(html).toContain('data-testid="extraction-row-jsonPath-1"');
    expect(html).toContain('placeholder="e.g. user.organization.tier"');
    expect(html).toContain('<option value="local-storage">Local Storage</option>');
    expect(html).toContain('<option value="session-storage" selected="">Session Storage</option>');
    for (const hidden of ['subdomain-1', 'path-1', 'queryKey-1', 'hashKey-1']) {
      expect(html).not.toContain(`extraction-row-${hidden}`);
    }
  });

  it('shows the Storage Key error on the row', () => {
    const html = renderToStaticMarkup(
      <ExtractionRow
        index={0}
        data={{ source: 'local-storage', storageKey: '', targetVariable: 'WS' }}
        error="Storage key is required."
        onChange={mock()}
        onRemove={mock()}
      />
    );
    expect(html).toContain('data-testid="extraction-row-error-0"');
    expect(html).toContain('Storage key is required.');
  });

  it('does not show storage fields for URL sources', () => {
    const html = renderToStaticMarkup(
      <ExtractionRow index={0} data={{ source: 'path', targetVariable: 'P' }} onChange={mock()} onRemove={mock()} />
    );
    expect(html).not.toContain('storageKey');
    expect(html).not.toContain('jsonPath');
  });
});
