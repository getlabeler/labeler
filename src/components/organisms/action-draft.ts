import type { Action } from '../../schema/configuration';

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
      bannerHeight: act.height ? act.height.replace('px', '') : '36',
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

export function hexToRgb(hex: string): string {
  const cleanHex = hex.replace('#', '').trim();
  if (cleanHex.length === 3) {
    const r = parseInt(cleanHex[0] + cleanHex[0], 16);
    const g = parseInt(cleanHex[1] + cleanHex[1], 16);
    const b = parseInt(cleanHex[2] + cleanHex[2], 16);
    return `rgb(${r}, ${g}, ${b})`;
  }
  if (cleanHex.length === 6) {
    const r = parseInt(cleanHex.substring(0, 2), 16);
    const g = parseInt(cleanHex.substring(2, 4), 16);
    const b = parseInt(cleanHex.substring(4, 6), 16);
    return `rgb(${r}, ${g}, ${b})`;
  }
  return hex;
}

export function colorToHex(color: string): string {
  const trimmed = color.trim().toLowerCase();
  const rgbMatch = trimmed.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
  if (rgbMatch) {
    const r = Math.min(255, Math.max(0, parseInt(rgbMatch[1], 10))).toString(16).padStart(2, '0');
    const g = Math.min(255, Math.max(0, parseInt(rgbMatch[2], 10))).toString(16).padStart(2, '0');
    const b = Math.min(255, Math.max(0, parseInt(rgbMatch[3], 10))).toString(16).padStart(2, '0');
    return `#${r}${g}${b}`;
  }
  if (trimmed.startsWith('#')) {
    if (trimmed.length === 4) {
      return `#${trimmed[1]}${trimmed[1]}${trimmed[2]}${trimmed[2]}${trimmed[3]}${trimmed[3]}`;
    }
    if (trimmed.length === 7) {
      return trimmed;
    }
  }
  if (trimmed === 'red') return '#ff0000';
  if (trimmed === 'blue') return '#0000ff';
  if (trimmed === 'green') return '#008000';
  return '#ff0000';
}

type ColorField = 'outlineColor' | 'bannerColor' | 'bannerTextColor' | 'tabColor' | 'badgeColor';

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
