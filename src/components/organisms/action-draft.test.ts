import { describe, expect, it } from 'bun:test';
import type { Action } from '../../schema/configuration';
import {
  actionTypeMeta,
  type ActionDraftType,
  buildActionFromDraft,
  withActiveState,
  colorPickerPatch,
  colorTextPatch,
  createActionDraft,
  draftFromAction,
} from './action-draft';

const build = (a: Action) => {
  const r = buildActionFromDraft(draftFromAction(a));
  if (!r.ok) throw new Error(r.error);
  return r.action;
};

describe('action-draft', () => {
  it('a new draft builds the default red page border', () => {
    expect(buildActionFromDraft(createActionDraft())).toEqual({
      ok: true,
      action: {
        type: 'page_border',
        color: 'rgb(255, 0, 0)',
        width: '4px',
        style: 'solid',
        opacity: 1,
        pulse: false,
        pulseDuration: undefined,
        flash: false,
      },
    });
  });

  it('round-trips each action type through the editor', () => {
    const banner: Action = {
      type: 'banner', position: 'bottom', text: 'PROD', content: 'PROD', height: '40px',
      color: '#123456', opacity: 0.5, textColor: '#ffffff', textFont: 'serif', font: 'serif', predicate: "$ENV == 'prod'",
    };
    expect(build(banner)).toEqual(banner);

    // Tab text is trimmed; the tab title renderer adds the space between prefix and title.
    const tab: Action = { type: 'tab_title', text: '[P]', content: '[P]', mode: 'prefix', color: '#06b6d4', groupTab: true };
    expect(build(tab)).toEqual(tab);

    const badge: Action = {
      type: 'corner_badge', corner: 'bottom-left', position: 'bottom-left', text: 'EU', content: 'EU', color: '#b71c1c', textColor: '#ffffff',
    };
    expect(build(badge)).toEqual(badge);

    const border: Action = {
      type: 'page_border', color: 'rgb(0, 0, 255)', width: '6px', style: 'solid', opacity: 0.8, pulse: true, pulseDuration: 2, flash: true,
    };
    expect(build(border)).toEqual(border);
  });

  it('opens legacy types as the editor types', () => {
    expect(draftFromAction({ type: 'border' }).actionType).toBe('page_border');
    expect(draftFromAction({ type: 'badge', text: 'x' }).actionType).toBe('corner_badge');
    expect(draftFromAction({ type: 'tab', text: 'x' }).actionType).toBe('tab');
  });

  it('requires banner and tab text', () => {
    expect(buildActionFromDraft(createActionDraft('banner'))).toEqual({ ok: false, error: 'Banner text is required' });
    expect(buildActionFromDraft(createActionDraft('tab_title'))).toEqual({ ok: false, error: 'Tab text is required' });
  });

  // specs/04-action/corner-badges/spec.md §1.7: empty or whitespace-only Badge Text blocks Save Action.
  it('requires corner badge text', () => {
    const required = { ok: false, error: 'Badge text is required' } as const;
    expect(buildActionFromDraft(createActionDraft('corner_badge'))).toEqual(required);
    expect(buildActionFromDraft({ ...createActionDraft('corner_badge'), badgeText: '   ' })).toEqual(required);
    expect(buildActionFromDraft({ ...createActionDraft('corner_badge'), badgeText: ' UAT ' })).toMatchObject({
      ok: true,
      action: { type: 'corner_badge', text: 'UAT', content: 'UAT' },
    });
  });

  it('keeps the color picker in step with the color field', () => {
    expect(colorPickerPatch('bannerColor', '#00ff00')).toEqual({ bannerColorPicker: '#00ff00', bannerColor: 'rgb(0, 255, 0)' });
    expect(colorTextPatch('tabColor', 'rgb(0, 0, 255)')).toEqual({ tabColor: 'rgb(0, 0, 255)', tabColorPicker: '#0000ff' });
    // Text that is not a color: colorToHex falls back to red, so the picker shows red.
    expect(colorTextPatch('tabColor', '#12')).toEqual({ tabColor: '#12', tabColorPicker: '#ff0000' });
  });
});

describe('actionTypeMeta', () => {
  it('gives each action type its header badge', () => {
    const meta = (actionType: ActionDraftType, bannerPosition: 'top' | 'bottom' = 'top') =>
      actionTypeMeta({ actionType, bannerPosition });
    expect(meta('tab')).toMatchObject({ badgeClass: 'badge-cyan', label: 'Browser Tab' });
    expect(meta('tab_title')).toMatchObject({ badgeClass: 'badge-cyan', label: 'Browser Tab' });
    expect(meta('banner')).toMatchObject({ badgeClass: 'badge-red', label: 'Top Banner' });
    expect(meta('banner', 'bottom')).toMatchObject({ badgeClass: 'badge-red', label: 'Bottom Banner' });
    expect(meta('corner_badge')).toMatchObject({ badgeClass: 'badge-neutral', label: 'Corner Badge' });
    expect(meta('page_border')).toMatchObject({ badgeClass: 'badge-blue', label: 'Page Outline' });
  });

  it('puts the banner position in the banner description', () => {
    expect(actionTypeMeta({ actionType: 'banner', bannerPosition: 'bottom' }).description).toBe(
      'Renders a bottom banner across the viewport displaying the specified label.',
    );
  });
});

describe('withActiveState', () => {
  it('writes isActive: false to switch an action off', () => {
    expect(withActiveState({ type: 'banner', content: 'X' }, false)).toEqual({ type: 'banner', content: 'X', isActive: false });
  });

  it('removes the key to switch an action on, because missing means on', () => {
    const on = withActiveState({ type: 'banner', content: 'X', isActive: false }, true);
    expect(on).toEqual({ type: 'banner', content: 'X' });
    expect('isActive' in on).toBe(false);
  });

  it('does not change the action it is given', () => {
    const original = { type: 'banner' as const, isActive: false };
    withActiveState(original, true);
    expect(original.isActive).toBe(false);
  });
});
