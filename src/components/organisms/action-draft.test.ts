import { describe, expect, it } from 'bun:test';
import type { Action } from '../../schema/configuration';
import {
  actionTypeMeta,
  type ActionDraftType,
  buildActionFromDraft,
  withEnabledState,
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
  it('a new draft builds the default red page border with ACTION_DEFAULTS and a generated id', () => {
    const built = buildActionFromDraft(createActionDraft());
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.action).toMatchObject({
      type: 'page-border',
      color: '#dc2626',
      width: 4,
      style: 'solid',
      opacity: 1,
      pulse: false,
      flash: false,
    });
    expect(built.action.id).toBeTruthy();
    expect('pulseDuration' in built.action).toBe(false);
  });

  it('round-trips each canonical v1 action type through the editor without dual-writing', () => {
    const banner: Action = {
      id: 'act-banner',
      type: 'banner',
      position: 'bottom',
      text: 'PROD',
      height: 40,
      color: '#123456',
      opacity: 0.5,
      textColor: '#ffffff',
      textFont: 'serif',
      textSize: 16,
      predicate: "$ENV == 'prod'",
    };
    const builtBanner = build(banner);
    expect(builtBanner).toEqual(banner);
    expect('content' in builtBanner).toBe(false);
    expect('font' in builtBanner).toBe(false);

    const topBanner: Action = {
      id: 'act-top-banner',
      type: 'banner',
      position: 'top',
      positionMode: 'fixed-overlay',
      text: 'TOP',
      height: 36,
      color: '#dc2626',
      opacity: 1,
      textColor: '#ffffff',
      textFont: 'sans-serif',
      textSize: 14,
    };
    expect(build(topBanner)).toEqual(topBanner);

    // Switching top banner with positionMode to bottom drops positionMode (Layer 2 forbids it on bottom).
    const switchedToBottom = buildActionFromDraft({ ...draftFromAction(topBanner), bannerPosition: 'bottom' });
    expect(switchedToBottom.ok).toBe(true);
    if (switchedToBottom.ok && switchedToBottom.action.type === 'banner') {
      expect(switchedToBottom.action.positionMode).toBeUndefined();
    }

    const tab: Action = {
      id: 'act-tab',
      type: 'browser-tab',
      text: '[P]',
      mode: 'prefix',
      color: '#06b6d4',
      groupTab: true,
    };
    const builtTab = build(tab);
    expect(builtTab).toEqual(tab);
    expect('content' in builtTab).toBe(false);

    const badge: Action = {
      id: 'act-badge',
      type: 'corner-badge',
      corner: 'bottom-left',
      text: 'EU',
      color: '#2e7d32',
      textColor: '#ffffff',
      textSize: 14,
    };
    const builtBadge = build(badge);
    expect(builtBadge).toEqual(badge);
    expect('position' in builtBadge).toBe(false);
    expect('content' in builtBadge).toBe(false);

    const border: Action = {
      id: 'act-border',
      type: 'page-border',
      color: 'rgb(0, 0, 255)',
      width: 6,
      style: 'dashed',
      opacity: 0.8,
      pulse: true,
      pulseDuration: 2,
      flash: true,
    };
    expect(build(border)).toEqual(border);
  });

  it('uses v1 ACTION_DEFAULTS for corner-badge color (#2e7d32) and browser-tab mode (prefix)', () => {
    const badgeDraft = createActionDraft('corner-badge');
    expect(badgeDraft.badgeColor).toBe('#2e7d32');
    expect(badgeDraft.badgeColorPicker).toBe('#2e7d32');

    const tabDraft = createActionDraft('browser-tab');
    expect(tabDraft.tabMode).toBe('prefix');
  });

  it('requires banner and tab text', () => {
    expect(buildActionFromDraft(createActionDraft('banner'))).toEqual({ ok: false, error: 'Banner text is required' });
    expect(buildActionFromDraft(createActionDraft('browser-tab'))).toEqual({ ok: false, error: 'Tab text is required' });
  });

  // specs/04-action/corner-badges/spec.md §1.7: empty or whitespace-only Badge Text blocks Save Action.
  it('requires corner badge text', () => {
    const required = { ok: false, error: 'Badge text is required' } as const;
    expect(buildActionFromDraft(createActionDraft('corner-badge'))).toEqual(required);
    expect(buildActionFromDraft({ ...createActionDraft('corner-badge'), badgeText: '   ' })).toEqual(required);
    expect(buildActionFromDraft({ ...createActionDraft('corner-badge'), badgeText: ' UAT ' })).toMatchObject({
      ok: true,
      action: { type: 'corner-badge', text: 'UAT' },
    });
  });

  it('keeps the color picker in step with the color field', () => {
    expect(colorPickerPatch('bannerColor', '#00ff00')).toEqual({
      bannerColorPicker: '#00ff00',
      bannerColor: 'rgb(0, 255, 0)',
    });
    expect(colorTextPatch('tabColor', 'rgb(0, 0, 255)')).toEqual({
      tabColor: 'rgb(0, 0, 255)',
      tabColorPicker: '#0000ff',
    });
    // Text that is not a color: colorToHex falls back to red, so the picker shows red.
    expect(colorTextPatch('tabColor', '#12')).toEqual({ tabColor: '#12', tabColorPicker: '#ff0000' });
  });
});

describe('actionTypeMeta', () => {
  it('gives each canonical action type its header badge', () => {
    const meta = (actionType: ActionDraftType, bannerPosition: 'top' | 'bottom' = 'top') =>
      actionTypeMeta({ actionType, bannerPosition });
    expect(meta('browser-tab')).toMatchObject({ badgeClass: 'badge-cyan', label: 'Browser Tab' });
    expect(meta('banner')).toMatchObject({ badgeClass: 'badge-red', label: 'Top Banner' });
    expect(meta('banner', 'bottom')).toMatchObject({ badgeClass: 'badge-red', label: 'Bottom Banner' });
    expect(meta('corner-badge')).toMatchObject({ badgeClass: 'badge-neutral', label: 'Corner Badge' });
    expect(meta('page-border')).toMatchObject({ badgeClass: 'badge-blue', label: 'Page Outline' });
    expect(meta('diagonal-banner')).toMatchObject({ badgeClass: 'badge-red', label: 'Diagonal Banner' });
  });

  it('puts the banner position in the banner description', () => {
    expect(actionTypeMeta({ actionType: 'banner', bannerPosition: 'bottom' }).description).toBe(
      'Renders a bottom banner across the viewport displaying the specified label.',
    );
  });
});

describe('withEnabledState', () => {
  it('writes enabled: false to switch an action off', () => {
    expect(withEnabledState({ type: 'banner', text: 'X' }, false)).toEqual({
      type: 'banner',
      text: 'X',
      enabled: false,
    });
  });

  it('removes the key to switch an action on, because missing means on', () => {
    const on = withEnabledState({ type: 'banner', text: 'X', enabled: false }, true);
    expect(on).toEqual({ type: 'banner', text: 'X' });
    expect('enabled' in on).toBe(false);
  });

  it('does not mutate the action it is given', () => {
    const original: Action = { type: 'banner', text: 'X', enabled: false };
    withEnabledState(original, true);
    expect(original.enabled).toBe(false);
  });
});

describe('regression tests (code review bugs 4a, 13)', () => {
  it('Bug 4a: preserves omitted banner height (auto-height) on unchanged round-trip', () => {
    const built = build({ type: 'banner', text: 'X' });
    expect(built.type).toBe('banner');
    if (built.type === 'banner') {
      expect(built.height).toBeUndefined();
      expect('height' in built).toBe(false);
    }
  });

  it('Bug 13: preserves enabled: false on round-trip through draftFromAction/buildActionFromDraft', () => {
    const built = build({ type: 'page-border', enabled: false });
    expect(built.enabled).toBe(false);
  });
});
