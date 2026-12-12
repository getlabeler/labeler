import { describe, expect, it, mock } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { ExtractionRow } from './ExtractionRow';
import type { Extraction } from '../../schema/configuration';

describe('ExtractionRow with an extraction the editor cannot edit', () => {
  it('renders a read-only summary with a remove button and no editable fields', () => {
    const preserved: Extraction = {
      type: 'url',
      part: 'href',
      capture: { pattern: '/t/(\\w+)' },
      targetVariable: 'SESSION',
    };
    const html = renderToStaticMarkup(
      <ExtractionRow
        index={0}
        data={{ source: 'domain', targetVariable: 'SESSION', preserved }}
        onChange={mock()}
        onRemove={mock()}
      />
    );
    expect(html).toContain('data-testid="extraction-row-readonly-0"');
    expect(html).toContain('url &quot;href&quot; → $SESSION');
    expect(html).toContain('kept');
    expect(html).toContain('data-testid="extraction-row-remove-0"');
    expect(html).not.toContain('extraction-row-source-0');
  });
});
