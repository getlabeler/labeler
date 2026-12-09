import { describe, expect, it } from 'bun:test';
import type { Action } from '../../schema/configuration';
import { actionTypeMeta, buildActionFromDraft, createActionDraft, draftFromAction } from './action-draft';

/** specs/04-action/diagonal-banner/spec.md §1.10 and §2: the editor fields and the saved JSON. */
describe('action-draft: diagonal banner', () => {
  it('a new diagonal draft has the spec defaults', () => {
    const d = createActionDraft('diagonal_banner');
    expect(d).toMatchObject({
      diagonalCorner: 'top-right',
      diagonalText: '',
      diagonalColor: '#dc2626',
      diagonalTextColor: '#ffffff',
      diagonalOpacity: '1',
      diagonalFont: 'sans-serif',
      diagonalTextSize: '14',
      diagonalHeight: '32',
      diagonalAngle: '45',
      diagonalDistance: '48',
    });
  });

  it('empty text blocks the save', () => {
    const r = buildActionFromDraft(createActionDraft('diagonal_banner'));
    expect(r).toEqual({ ok: false, error: 'Banner text is required' });
  });

  it('whitespace-only text blocks the save', () => {
    const r = buildActionFromDraft({ ...createActionDraft('diagonal_banner'), diagonalText: '   ' });
    expect(r).toEqual({ ok: false, error: 'Banner text is required' });
  });

  it('a save writes the canonical JSON', () => {
    const r = buildActionFromDraft({
      ...createActionDraft('diagonal_banner'),
      diagonalCorner: 'bottom-left',
      diagonalText: ' UAT ',
      diagonalAngle: '30',
      diagonalHeight: '40',
      diagonalDistance: '0',
      diagonalColor: '#1565c0',
    });
    expect(r).toEqual({
      ok: true,
      action: {
        type: 'diagonal_banner',
        corner: 'bottom-left',
        content: 'UAT',
        color: '#1565c0',
        textColor: '#ffffff',
        opacity: 1,
        textFont: 'sans-serif',
        textSize: '14px',
        height: '40px',
        angle: 30,
        distanceFromCorner: '0px',
      },
    });
  });

  it('decimal angles are kept', () => {
    const r = buildActionFromDraft({ ...createActionDraft('diagonal_banner'), diagonalText: 'X', diagonalAngle: '22.5' });
    expect(r.ok && r.action.angle).toBe(22.5);
  });

  it('an angle outside 0–90 or a negative distance typed by the user blocks the save', () => {
    const base = { ...createActionDraft('diagonal_banner'), diagonalText: 'X' };
    expect(buildActionFromDraft({ ...base, diagonalAngle: '91' }).ok).toBe(false);
    expect(buildActionFromDraft({ ...base, diagonalAngle: '-1' }).ok).toBe(false);
    expect(buildActionFromDraft({ ...base, diagonalDistance: '-5' }).ok).toBe(false);
  });

  it('editing loads every stored value', () => {
    const d = draftFromAction({
      type: 'diagonal_banner',
      corner: 'bottom-left',
      content: 'UAT',
      color: '#1565c0',
      textColor: '#000000',
      opacity: 0.8,
      textFont: 'monospace',
      textSize: '16px',
      height: '40px',
      angle: 30,
      distanceFromCorner: '0px',
      predicate: "$ENV == 'uat'",
    });
    expect(d).toMatchObject({
      actionType: 'diagonal_banner',
      actionPredicate: "$ENV == 'uat'",
      diagonalCorner: 'bottom-left',
      diagonalText: 'UAT',
      diagonalColor: '#1565c0',
      diagonalColorPicker: '#1565c0',
      diagonalTextColor: '#000000',
      diagonalOpacity: '0.8',
      diagonalFont: 'monospace',
      diagonalTextSize: '16',
      diagonalHeight: '40',
      diagonalAngle: '30',
      diagonalDistance: '0',
    });
  });

  it('a stored out-of-range angle and a numeric height survive a save without changes', () => {
    const stored: Action = { type: 'diagonal_banner', content: 'X', angle: 120, height: 32 };
    const r = buildActionFromDraft(draftFromAction(stored));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.action.angle).toBe(120);
    expect(r.action.height).toBe(32);
  });

  it('the header badge reads Diagonal Banner', () => {
    expect(actionTypeMeta({ actionType: 'diagonal_banner', bannerPosition: 'top' }).label).toBe('Diagonal Banner');
  });
});
