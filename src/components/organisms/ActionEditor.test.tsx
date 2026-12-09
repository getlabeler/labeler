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
): string {
  return renderToStaticMarkup(
    <ActionEditor
      draft={{ ...createActionDraft(type), ...draft }}
      editingIndex={null}
      errorMessage={errorMessage}
      declaredVariables={[]}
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

  it('shows the prompt for whitespace-only text, which saves as empty', () => {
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
});
