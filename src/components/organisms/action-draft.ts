import type { Action } from '../../schema/configuration';
import { colorToHex, hexToRgb } from '../color';

export { colorToHex, hexToRgb };

/**
 * The fields of the open action editor (Stage 4). Pure data: no React, no chrome.*.
 * Numbers stay strings while the user types; `buildActionFromDraft` converts them.
 */
export type ActionDraftType = 'page_border' | 'banner' | 'tab' | 'tab_title' | 'corner_badge';
export type BadgeCorner = 'top-right' | 'top-left' | 'bottom-right' | 'bottom-left';

export interface ActionDraft {
  actionType: ActionDraftType;
  actionPredicate: string;

  outlineThickness: string;
  outlineColor: string;
  outlineColorPicker: string;
  outlineOpacity: string;
  outlinePulse: boolean;
  outlinePulseDuration: string;
  outlineFlash: boolean;

  bannerPosition: 'top' | 'bottom';
  bannerText: string;
  bannerHeight: string;
  bannerColor: string;
  bannerColorPicker: string;
  bannerOpacity: string;
  bannerTextColor: string;
  bannerTextColorPicker: string;
  bannerFont: string;

  tabText: string;
  tabMode: 'prefix' | 'suffix' | 'replace';
  tabColor: string;
  tabColorPicker: string;
  groupTab: boolean;

  badgeCorner: BadgeCorner;
  badgeText: string;
  badgeColor: string;
  badgeColorPicker: string;
  badgeTextColor: string;
}

export function createActionDraft(actionType: ActionDraftType = 'page_border'): ActionDraft {
  return {
    actionType,
    actionPredicate: '',
    outlineThickness: '4',
    outlineColor: 'rgb(255, 0, 0)',
    outlineColorPicker: '#ff0000',
    outlineOpacity: '100',
    outlinePulse: false,
    outlinePulseDuration: '3',
    outlineFlash: false,
    bannerPosition: 'top',
    bannerText: '',
    bannerHeight: '36',
    bannerColor: '#dc2626',
    bannerColorPicker: '#dc2626',
    bannerOpacity: '100',
    bannerTextColor: '#ffffff',
    bannerTextColorPicker: '#ffffff',
    bannerFont: 'sans-serif',
    tabText: '',
    tabMode: 'replace',
    tabColor: '#06b6d4',
    tabColorPicker: '#06b6d4',
    groupTab: false,
    badgeCorner: 'top-right',
    badgeText: '',
    badgeColor: '#b71c1c',
    badgeColorPicker: '#b71c1c',
    badgeTextColor: '#ffffff',
  };
}

const percent = (opacity: number | undefined) =>
  opacity !== undefined ? String(Math.round(opacity * 100)) : '100';

/** Opens a stored action in the editor. Fields of other action types keep their defaults. */
export function draftFromAction(act: Action): ActionDraft {
  const base = createActionDraft();
  const predicate = typeof act.predicate === 'string' ? act.predicate : '';

  if (act.type === 'banner') {
    const color = act.color || '#dc2626';
    const textColor = act.textColor || '#ffffff';
    return {
      ...base,
      actionType: 'banner',
      actionPredicate: predicate,
      bannerPosition: act.position === 'bottom' ? 'bottom' : 'top',
      bannerText: act.content || act.text || '',
      bannerHeight: act.height ? String(act.height).replace('px', '') : '36',
      bannerColor: color,
      bannerColorPicker: colorToHex(color),
      bannerOpacity: percent(act.opacity),
      bannerTextColor: textColor,
      bannerTextColorPicker: colorToHex(textColor),
      bannerFont: act.textFont || act.font || 'sans-serif',
    };
  }
  if (act.type === 'tab' || act.type === 'tab_title') {
    const color = act.color || '#06b6d4';
    return {
      ...base,
      actionType: act.type === 'tab' ? 'tab' : 'tab_title',
      actionPredicate: predicate,
      tabText: act.text || act.content || '',
      tabMode: (act.mode as ActionDraft['tabMode']) || 'replace',
      tabColor: color,
      tabColorPicker: colorToHex(color),
      groupTab: Boolean(act.groupTab),
    };
  }
  if (act.type === 'corner_badge' || act.type === 'badge') {
    const color = act.color || '#b71c1c';
    return {
      ...base,
      actionType: 'corner_badge',
      actionPredicate: predicate,
      badgeCorner: (act.corner || act.position || 'top-right') as BadgeCorner,
      badgeText: act.text || act.content || '',
      badgeColor: color,
      badgeColorPicker: colorToHex(color),
      badgeTextColor: act.textColor || '#ffffff',
    };
  }
  const color = act.color || 'rgb(255, 0, 0)';
  return {
    ...base,
    actionType: 'page_border',
    actionPredicate: predicate,
    outlineThickness: act.width ? act.width.replace('px', '') : '4',
    outlineColor: color,
    outlineColorPicker: colorToHex(color),
    outlineOpacity: percent(act.opacity),
    outlinePulse: Boolean(act.pulse),
    outlinePulseDuration: act.pulseDuration !== undefined ? String(act.pulseDuration) : '3',
    outlineFlash: Boolean(act.flash),
  };
}

export type BuildActionResult = { ok: true; action: Action } | { ok: false; error: string };

const toOpacity = (value: string) => Math.min(1, Math.max(0, (parseFloat(value) || 100) / 100));
const toPx = (value: string, fallback: string) =>
  value.trim() ? `${value.trim().replace(/px$/, '')}px` : fallback;

/**
 * Builds the action that the draft describes, with its trimmed predicate.
 * The predicate itself is validated by the caller, which knows the declared variables.
 */
export function buildActionFromDraft(d: ActionDraft): BuildActionResult {
  let body: Action;
  if (d.actionType === 'banner') {
    if (!d.bannerText.trim()) return { ok: false, error: 'Banner text is required' };
    body = {
      type: 'banner',
      position: d.bannerPosition,
      text: d.bannerText.trim(),
      content: d.bannerText.trim(),
      height: toPx(d.bannerHeight, '36px'),
      color: d.bannerColor.trim() || '#dc2626',
      opacity: toOpacity(d.bannerOpacity),
      textColor: d.bannerTextColor.trim() || '#ffffff',
      textFont: d.bannerFont || 'sans-serif',
      font: d.bannerFont || 'sans-serif',
    };
  } else if (d.actionType === 'tab' || d.actionType === 'tab_title') {
    if (!d.tabText.trim()) return { ok: false, error: 'Tab text is required' };
    body = {
      type: d.actionType === 'tab' ? 'tab' : 'tab_title',
      text: d.tabText.trim(),
      content: d.tabText.trim(),
      mode: d.tabMode,
      color: d.tabColor.trim() || '#06b6d4',
      groupTab: d.groupTab,
    };
  } else if (d.actionType === 'corner_badge') {
    const text = d.badgeText.trim();
    body = {
      type: 'corner_badge',
      corner: d.badgeCorner,
      position: d.badgeCorner,
      text,
      content: text,
      color: d.badgeColor.trim() || '#b71c1c',
      textColor: d.badgeTextColor.trim() || '#ffffff',
    };
  } else {
    body = {
      type: 'page_border',
      color: d.outlineColor.trim() || 'rgb(255, 0, 0)',
      width: toPx(d.outlineThickness, '4px'),
      style: 'solid',
      opacity: toOpacity(d.outlineOpacity),
      pulse: d.outlinePulse,
      pulseDuration: d.outlinePulse ? parseFloat(d.outlinePulseDuration) || 3 : undefined,
      flash: d.outlineFlash,
    };
  }
  const predicate = d.actionPredicate.trim();
  return { ok: true, action: predicate ? { ...body, predicate } : body };
}

export interface ActionTypeMeta {
  /** The class of the badge in the editor header. */
  badgeClass: 'badge-cyan' | 'badge-red' | 'badge-neutral' | 'badge-blue';
  /** The text of the badge in the editor header. */
  label: string;
  /** The sentence under the preview. */
  description: string;
}

/** The header badge and the description for the action type of a draft. */
export function actionTypeMeta(d: Pick<ActionDraft, 'actionType' | 'bannerPosition'>): ActionTypeMeta {
  switch (d.actionType) {
    case 'tab':
    case 'tab_title':
      return {
        badgeClass: 'badge-cyan',
        label: 'Browser Tab',
        description: 'Customizes the browser tab name and favicon indicator color when this configuration matches.',
      };
    case 'banner':
      return {
        badgeClass: 'badge-red',
        label: d.bannerPosition === 'bottom' ? 'Bottom Banner' : 'Top Banner',
        description: `Renders a ${d.bannerPosition} banner across the viewport displaying the specified label.`,
      };
    case 'corner_badge':
      return {
        badgeClass: 'badge-neutral',
        label: 'Corner Badge',
        description: 'Renders a compact badge pinned to the selected corner of the viewport.',
      };
    default:
      return {
        badgeClass: 'badge-blue',
        label: 'Page Outline',
        description:
          'Renders a continuous perimeter border around the entire viewport without blocking mouse clicks or interactions.',
      };
  }
}

type ColorField ='outlineColor' | 'bannerColor' | 'bannerTextColor' | 'tabColor' | 'badgeColor';

/** The patch for a color wheel change: the picker keeps the hex, the field gets rgb(). */
export function colorPickerPatch(field: ColorField, hex: string): Partial<ActionDraft> {
  return { [`${field}Picker`]: hex, [field]: hexToRgb(hex) } as Partial<ActionDraft>;
}

/** The patch for a typed color: the picker follows only when the text is a valid color. */
export function colorTextPatch(field: ColorField, text: string): Partial<ActionDraft> {
  const hex = colorToHex(text);
  const patch = { [field]: text } as Partial<ActionDraft>;
  if (hex.startsWith('#') && hex.length === 7) {
    Object.assign(patch, { [`${field}Picker`]: hex });
  }
  return patch;
}

/**
 * Sets an action on or off. Off writes `isActive: false`. On removes the key,
 * because a missing `isActive` means on (multiple-actions spec §3, Disabling Actions).
 */
export function withActiveState(action: Action, active: boolean): Action {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { isActive: _ignored, ...rest } = action;
  return active ? rest : { ...rest, isActive: false };
}
