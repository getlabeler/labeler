import { describe, expect, it, mock } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { ActionEditor } from './ActionEditor';
import { createActionDraft, type ActionDraft } from './action-draft';

/** The text inside the corner badge preview (specs/04-action/corner-badges/spec.md §1.6). */
function badgePreviewText(draft: Partial<ActionDraft>): string {
  const html = renderToStaticMarkup(
    <ActionEditor
      draft={{ ...createActionDraft('corner_badge'), ...draft }}
      editingIndex={null}
      declaredVariables={[]}
      onDraftChange={mock()}
      onClearActionError={mock()}
      onClearFormError={mock()}
      onSave={mock()}
      onCancel={mock()}
    />
  );
  const match = html.match(/data-testid="preview-corner-badge"[^>]*>(.*?)<\/div>/s);
  if (!match) throw new Error('preview-corner-badge not rendered');
  return match[1].replace(/<[^>]+>/g, '');
}

describe('ActionEditor: corner badge preview', () => {
  it('shows a prompt, not a sample value, while Badge Text is empty', () => {
    const text = badgePreviewText({ badgeText: '' });
    expect(text).toBe('(Enter badge text...)');
    expect(text).not.toContain('LIVE DB');
  });

  it('shows the typed Badge Text', () => {
    expect(badgePreviewText({ badgeText: 'UAT' })).toBe('UAT');
  });
});
