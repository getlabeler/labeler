import { describe, expect, it } from 'bun:test';
import { actionTypeMeta, buildActionFromDraft, createActionDraft, draftFromAction } from './action-draft';

/** specs/04-action/diagonal-banner/spec.md §1.10 and §2: the editor fields and the saved JSON. */
describe('action-draft: diagonal banner', () => {
  it('a new diagonal draft has the spec defaults', () => {
    const d = createActionDraft('diagonal-banner');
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
    const r = buildActionFromDraft(createActionDraft('diagonal-banner'));
    expect(r).toEqual({ ok: false, error: 'Banner text is required' });
  });

  it('whitespace-only text blocks the save', () => {
    const r = buildActionFromDraft({ ...createActionDraft('diagonal-banner'), diagonalText: '   ' });
    expect(r).toEqual({ ok: false, error: 'Banner text is required' });
  });

  it('a save writes the canonical v1 JSON with numeric px fields', () => {
    const r = buildActionFromDraft({
      ...createActionDraft('diagonal-banner'),
      id: 'act-diag-1',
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
        id: 'act-diag-1',
        type: 'diagonal-banner',
        corner: 'bottom-left',
        text: 'UAT',
        color: '#1565c0',
        textColor: '#ffffff',
        opacity: 1,
        textFont: 'sans-serif',
        textSize: 14,
        height: 40,
        angle: 30,
        distanceFromCorner: 0,
      },
    });
  });

  it('decimal angles are kept', () => {
    const r = buildActionFromDraft({
      ...createActionDraft('diagonal-banner'),
      diagonalText: 'X',
      diagonalAngle: '22.5',
    });
    expect(r.ok && r.action.type === 'diagonal-banner' && r.action.angle).toBe(22.5);
  });

  it('an angle outside 0–90 or a negative distance typed by the user blocks the save', () => {
    const base = { ...createActionDraft('diagonal-banner'), diagonalText: 'X' };
    expect(buildActionFromDraft({ ...base, diagonalAngle: '91' }).ok).toBe(false);
    expect(buildActionFromDraft({ ...base, diagonalAngle: '-1' }).ok).toBe(false);
    expect(buildActionFromDraft({ ...base, diagonalDistance: '-5' }).ok).toBe(false);
    expect(buildActionFromDraft({ ...base, diagonalHeight: '0' }).ok).toBe(false);
  });

  it('editing loads every stored value', () => {
    const d = draftFromAction({
      id: 'act-diag-2',
      type: 'diagonal-banner',
      corner: 'bottom-left',
      text: 'UAT',
      color: '#1565c0',
      textColor: '#000000',
      opacity: 0.8,
      textFont: 'monospace',
      textSize: 16,
      height: 40,
      angle: 30,
      distanceFromCorner: 0,
      predicate: "$ENV == 'uat'",
    });
    expect(d).toMatchObject({
      id: 'act-diag-2',
      actionType: 'diagonal-banner',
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

  it('the header badge reads Diagonal Banner', () => {
    expect(actionTypeMeta({ actionType: 'diagonal-banner', bannerPosition: 'top' }).label).toBe('Diagonal Banner');
  });
});
