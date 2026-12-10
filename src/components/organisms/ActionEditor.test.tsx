import { describe, expect, it, mock } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { ActionEditor } from './ActionEditor';
import { createActionDraft, type ActionDraft } from './action-draft';
import type { TabContextHookResult } from '../../hooks/useTabContext';

function renderEditor(
  type: ActionDraft['actionType'],
  draft: Partial<ActionDraft>,
  tabContext?: TabContextHookResult,
  errorMessage?: string,
  formErrorMessage?: string,
  declaredVariables: readonly string[] = [],
): string {
  return renderToStaticMarkup(
    <ActionEditor
      draft={{ ...createActionDraft(type), ...draft }}
      editingIndex={null}
      errorMessage={errorMessage}
      formErrorMessage={formErrorMessage}
      declaredVariables={declaredVariables}
      tabContext={tabContext}
      onDraftChange={mock()}
      onClearActionError={mock()}
      onClearFormError={mock()}
      onSave={mock()}
      onCancel={mock()}
    />
  );
}

function renderBadgeEditor(draft: Partial<ActionDraft>, tabContext?: TabContextHookResult, errorMessage?: string): string {
  return renderEditor('corner_badge', draft, tabContext, errorMessage);
}

/** The text inside the corner badge preview (specs/04-action/corner-badges/spec.md §1.6). */
function badgePreviewText(draft: Partial<ActionDraft>, tabContext?: TabContextHookResult): string {
  const html = renderBadgeEditor(draft, tabContext);
  const match = html.match(/data-testid="preview-corner-badge"[^>]*>(.*?)<\/div>/s);
  if (!match) throw new Error('preview-corner-badge not rendered');
  return match[1].replace(/<[^>]+>/g, '');
}

const PROMPT = '(Enter badge text...)';

describe('ActionEditor: corner badge preview', () => {
  it('shows a prompt, not a sample value, for a new corner badge', () => {
    const text = badgePreviewText({});
    expect(text).toBe(PROMPT);
    expect(text).not.toContain('LIVE DB');
  });

  it('keeps the sample value only as the input placeholder', () => {
    expect(renderBadgeEditor({})).toMatch(/placeholder="e\.g\. LIVE DB"[^>]*data-testid="input-badge-text"/);
  });

  it('shows the prompt for whitespace-only text, which cannot be saved', () => {
    expect(badgePreviewText({ badgeText: '   ' })).toBe(PROMPT);
  });

  it('shows the typed Badge Text', () => {
    expect(badgePreviewText({ badgeText: 'UAT' })).toBe('UAT');
  });

  it('shows a variable with an empty value as empty, not as the prompt', () => {
    const tabContext: TabContextHookResult = {
      state: 'ready',
      variables: [],
      variablesMap: { ENV: '' },
      refresh: mock(),
    };
    expect(badgePreviewText({ badgeText: '{{$ENV}}' }, tabContext)).toBe('');
  });
});

/** specs/04-action/corner-badges/spec.md §1.7: the Badge Text error under the field. */
describe('ActionEditor: corner badge text error', () => {
  it('shows "Badge text is required" when Save Action fails on empty text', () => {
    const html = renderBadgeEditor({}, undefined, 'Badge text is required');
    expect(html).toMatch(/data-testid="error-badge-text"[^>]*>Badge text is required</);
  });

  // Same rule as Banner Text and the diagonal Banner Text: a blocked Save Configuration marks empty required text.
  it('shows the badge text error with a form error while Badge Text is empty', () => {
    const html = renderEditor('corner_badge', {}, undefined, undefined, 'Configuration name is required');
    expect(html).toMatch(/data-testid="error-badge-text"[^>]*>Badge text is required</);
  });

  it('shows the badge text error with a form error while Badge Text is only whitespace', () => {
    const html = renderEditor('corner_badge', { badgeText: '   ' }, undefined, undefined, 'Configuration name is required');
    expect(html).toContain('data-testid="error-badge-text"');
  });

  it('shows no badge text error with a form error when Badge Text is filled in', () => {
    const html = renderEditor('corner_badge', { badgeText: 'UAT' }, undefined, undefined, 'Configuration name is required');
    expect(html).not.toContain('error-badge-text');
  });

  it('shows no badge text error without an error', () => {
    expect(renderBadgeEditor({})).not.toContain('error-badge-text');
  });
});

/** The text inside the diagonal banner preview (specs/04-action/diagonal-banner/spec.md §1.10). */
function diagonalPreviewText(draft: Partial<ActionDraft>, tabContext?: TabContextHookResult): string {
  const html = renderEditor('diagonal_banner', draft, tabContext);
  const match = html.match(/data-testid="preview-diagonal-banner".*?<text[^>]*>(.*?)<\/text>/s);
  if (!match) throw new Error('preview-diagonal-banner text not rendered');
  return match[1];
}

const DIAGONAL_PROMPT = '(Enter banner text...)';

describe('ActionEditor: diagonal banner preview', () => {
  it('shows a prompt, not a sample value, for a new diagonal banner', () => {
    const text = diagonalPreviewText({});
    expect(text).toBe(DIAGONAL_PROMPT);
    expect(text).not.toContain('PROD');
  });

  it('keeps the example only as the input placeholder', () => {
    expect(renderEditor('diagonal_banner', {})).toMatch(/placeholder="e\.g\. PROD \{\{\$ENV\}\}"[^>]*data-testid="input-diagonal-text"/);
  });

  it('shows the prompt for whitespace-only text, which cannot be saved', () => {
    expect(diagonalPreviewText({ diagonalText: '   ' })).toBe(DIAGONAL_PROMPT);
  });

  it('shows the typed Banner Text', () => {
    expect(diagonalPreviewText({ diagonalText: 'UAT' })).toBe('UAT');
  });

  // Mirrors the corner badge: the preview shows Tab Context values; an empty value shows as empty, not as the prompt.
  const withEnv = (value: string): TabContextHookResult => ({
    state: 'ready',
    variables: [],
    variablesMap: { ENV: value },
    refresh: mock(),
  });

  it('shows the Tab Context value of a variable', () => {
    expect(diagonalPreviewText({ diagonalText: '{{$ENV}}' }, withEnv('PROD'))).toBe('PROD');
  });

  it('shows a variable with an empty value as empty, not as the prompt', () => {
    expect(diagonalPreviewText({ diagonalText: '{{$ENV}}' }, withEnv(''))).toBe('');
  });
});

/** specs/06-user-interface/variable-syntax-help/spec.md: tooltip and quick-insert chips coverage. */
describe('ActionEditor: variable syntax help and quick-insert chips', () => {
  const coveredTypes: Array<{
    type: ActionDraft['actionType'];
    inputTestId: string;
    placeholder: string;
  }> = [
    { type: 'banner', inputTestId: 'input-banner-text', placeholder: 'e.g. STAGING ENVIRONMENT' },
    { type: 'tab_title', inputTestId: 'input-tab-text', placeholder: 'e.g. [PROD] Acme Console' },
    { type: 'tab', inputTestId: 'input-tab-text', placeholder: 'e.g. [PROD] Acme Console' },
    { type: 'corner_badge', inputTestId: 'input-badge-text', placeholder: 'e.g. LIVE DB' },
    { type: 'diagonal_banner', inputTestId: 'input-diagonal-text', placeholder: 'e.g. PROD {{$ENV}}' },
  ];

  for (const { type, inputTestId, placeholder } of coveredTypes) {
    it(`renders syntax help trigger and quick-insert chips for ${type}`, () => {
      const html = renderEditor(type, {}, undefined, undefined, undefined, ['ENV', 'ROLE']);
      expect(html).toContain('data-testid="btn-variable-syntax-help"');
      expect(html).not.toContain('data-testid="tooltip-variable-syntax"');
      expect(html).toContain('data-testid="action-variable-chips"');
      expect(html).toContain('data-testid="btn-insert-action-variable-ENV"');
      expect(html).toContain('data-testid="btn-insert-action-variable-ROLE"');
      expect(html).toContain(`data-testid="${inputTestId}"`);
      expect(html).toContain(`placeholder="${placeholder}"`);
    });

    it(`omits quick-insert chips for ${type} when no variables are declared`, () => {
      const html = renderEditor(type, {}, undefined, undefined, undefined, []);
      expect(html).toContain('data-testid="btn-variable-syntax-help"');
      expect(html).not.toContain('data-testid="action-variable-chips"');
    });
  }

  it('does not render syntax help or chips for page_border', () => {
    const html = renderEditor('page_border', {}, undefined, undefined, undefined, ['ENV', 'ROLE']);
    expect(html).not.toContain('data-testid="btn-variable-syntax-help"');
    expect(html).not.toContain('data-testid="action-variable-chips"');
  });
});
