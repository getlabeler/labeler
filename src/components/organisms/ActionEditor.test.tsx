import { describe, expect, it, mock } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { ActionEditor } from './ActionEditor';
import { createActionDraft, type ActionDraft } from './action-draft';
import type { TabContextHookResult } from '../../hooks/useTabContext';

function renderBadgeEditor(draft: Partial<ActionDraft>, tabContext?: TabContextHookResult): string {
  return renderToStaticMarkup(
    <ActionEditor
      draft={{ ...createActionDraft('corner_badge'), ...draft }}
      editingIndex={null}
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
