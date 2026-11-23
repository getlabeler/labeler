import { describe, expect, it, mock } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { TargetStage } from './TargetStage';
import { ExtractionsList } from './ExtractionsList';
import { TransformationsList } from './TransformationsList';
import { ActionsList } from './ActionsList';

const tag = (html: string, id: string) =>
  html.match(new RegExp(`<[a-z]+[^>]*data-testid="${id}"[^>]*>`))?.[0] ?? null;

describe('Add/Edit Configuration stages', () => {
  const stages = [
    renderToStaticMarkup(
      <TargetStage domain="app.labeler.test" matchType="exact" onDomainChange={mock()} onMatchTypeChange={mock()} />
    ),
    renderToStaticMarkup(<ExtractionsList extractions={[]} onAdd={mock()} onChange={mock()} onRemove={mock()} />),
    renderToStaticMarkup(<TransformationsList steps={[]} extractionVariables={[]} onChange={mock()} />),
    renderToStaticMarkup(
      <ActionsList actions={[]} onAddActionClick={mock()} onEditAction={mock()} onDeleteAction={mock()} onReorderActions={mock()} />
    ),
  ];
  const ids = ['section-target-summary', 'section-extractions-summary', 'section-transformations-summary', 'section-actions-list'];

  it('gives every stage the same frame with the left accent', () => {
    ids.forEach((id, i) => {
      expect(tag(stages[i], id)).toContain('pipeline-stage');
    });
  });

  it('uses the same icon-only + button with an accessible name for every list stage', () => {
    const adds: [number, string, string][] = [
      [1, 'btn-add-extraction', 'Add extraction'],
      [2, 'btn-add-transformation', 'Add transformation step'],
      [3, 'btn-add-action', 'Add action'],
    ];
    for (const [i, id, label] of adds) {
      const button = tag(stages[i], id)!;
      expect(button).toContain('btn-icon-add');
      expect(button).toContain(`aria-label="${label}"`);
      expect(button).toContain(`title="${label}"`);
    }
    expect(stages[0]).not.toContain('btn-icon-add');
  });

  it('shows list counts as "N Configured"', () => {
    expect(stages[1]).toContain('0 Configured');
    expect(stages[2]).toContain('0 Configured');
    expect(stages[3]).toContain('0 Configured');
  });
});

describe('TargetStage', () => {
  const render = (props: Partial<Parameters<typeof TargetStage>[0]> = {}) =>
    renderToStaticMarkup(
      <TargetStage domain="" matchType="exact" onDomainChange={mock()} onMatchTypeChange={mock()} {...props} />
    );

  it('shows the required error only when asked and the domain is empty', () => {
    expect(render()).not.toContain('error-config-domain');
    expect(render({ showRequiredError: true })).toContain('Target domain is required');
    expect(render({ showRequiredError: true, matchType: 'regex' })).toContain('Regular expression is required');
    expect(render({ showRequiredError: true, domain: '10.0.0.5:8080' })).not.toContain('error-config-domain');
  });

  it('shows the regex error for a non-empty pattern', () => {
    const html = render({ matchType: 'regex', domain: '([a-z', regexError: 'Invalid regular expression' });
    expect(html).toContain('data-testid="error-config-domain-regex"');
    expect(tag(html, 'input-config-domain')).toContain('input-invalid');
  });
});

describe('ExtractionsList', () => {
  it('renders one row per extraction with a trash-can remove button', () => {
    const html = renderToStaticMarkup(
      <ExtractionsList
        extractions={[
          { source: 'domain', targetVariable: 'ENV' },
          { source: 'query', queryKey: 'tenant', targetVariable: 'TENANT' },
        ]}
        onAdd={mock()}
        onChange={mock()}
        onRemove={mock()}
      />
    );
    expect(html).toContain('2 Configured');
    const remove = tag(html, 'extraction-row-remove-1')!;
    expect(remove).toContain('btn-icon-danger');
    expect(remove).toContain('aria-label="Remove extraction 2"');
    expect(html).toContain('icon-trash');
  });
});
