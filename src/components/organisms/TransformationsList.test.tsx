import { describe, expect, it, mock } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { TransformationsList } from './TransformationsList';

describe('TransformationsList', () => {
  it('shows 0 Configured and the add button when empty', () => {
    const html = renderToStaticMarkup(<TransformationsList steps={[]} extractionVariables={['ENV']} onChange={mock()} />);
    expect(html).toContain('data-testid="section-transformations-summary"');
    expect(html).toContain('data-testid="badge-transformations-count"');
    expect(html).toContain('0 Configured');
    expect(html).toContain('data-testid="btn-add-transformation"');
  });

  it('renders steps as Reorderable List rows keyed by step id, with per-position variables', () => {
    const html = renderToStaticMarkup(
      <TransformationsList
        steps={[
          { id: 'a', operation: 'trim', sourceVariable: 'ENV', targetVariable: 'CLEAN' },
          { id: 'b', operation: 'to-upper', sourceVariable: 'CLEAN' },
        ]}
        extractionVariables={['ENV']}
        errors={{ b: 'boom' }}
        onChange={mock()}
      />
    );
    expect(html).toContain('2 Configured');
    // Positions are 1-based.
    expect(html).toContain('Step #1');
    expect(html).toContain('Step #2');
    expect(html).not.toContain('Step #0');
    expect(html).toContain('data-testid="transformation-row-a"');
    expect(html).toContain('data-testid="transformation-row-b"');
    expect(html).toContain('data-testid="transformation-drag-handle-a"');
    expect(html).toContain('data-testid="error-transformation-b"');
    // Step a may only use ENV; step b may also use CLEAN.
    const stepA = html.slice(html.indexOf('transformation-step-a'), html.indexOf('transformation-step-b'));
    expect(stepA).not.toContain('>$CLEAN</option>');
    const stepB = html.slice(html.indexOf('transformation-step-b'));
    expect(stepB).toContain('>$CLEAN</option>');
  });
});
