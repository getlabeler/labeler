import type { Action } from '../../schema/configuration';
import { colorToHex, hexToRgb } from '../color';
import { DIAGONAL_DEFAULTS } from '../../engine/actions/diagonal-banner';

export { colorToHex, hexToRgb };

/**
 * The fields of the open action editor (Stage 4). Pure data: no React, no chrome.*.
 * Numbers stay strings while the user types; `buildActionFromDraft` converts them.
 */
export type ActionDraftType = 'page_border' | 'banner' | 'tab' | 'tab_title' | 'corner_badge' | 'diagonal_banner';
export type BadgeCorner = 'top-right' | 'top-left' | 'bottom-right' | 'bottom-left';

export interface ActionDraft {
  actionType: ActionDraftType;
  actionPredicate: string;
  conditionError?: string | null;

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

  diagonalCorner: BadgeCorner;
  diagonalText: string;
  diagonalColor: string;
  diagonalColorPicker: string;
  diagonalTextColor: string;
  diagonalTextColorPicker: string;
  /** 0–1, as typed. */
  diagonalOpacity: string;
  diagonalFont: string;
  /** px numbers, as typed. */
  diagonalTextSize: string;
  diagonalHeight: string;
  diagonalAngle: string;
  diagonalDistance: string;
  /**
   * The stored values of an edited diagonal banner. A field the user did not change is saved
   * exactly as stored, so an out-of-range angle or a numeric height survives an edit (§2).
   */
  diagonalStored?: Pick<Action, 'angle' | 'height' | 'distanceFromCorner' | 'textSize'>;
}

export function createActionDraft(actionType: ActionDraftType = 'page_border'): ActionDraft {
  return {
    actionType,
    actionPredicate: '',
    conditionError: null,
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
    diagonalCorner: DIAGONAL_DEFAULTS.corner,
    diagonalText: '',
    diagonalColor: DIAGONAL_DEFAULTS.color,
    diagonalColorPicker: DIAGONAL_DEFAULTS.color,
    diagonalTextColor: DIAGONAL_DEFAULTS.textColor,
    diagonalTextColorPicker: DIAGONAL_DEFAULTS.textColor,
    diagonalOpacity: String(DIAGONAL_DEFAULTS.opacity),
    diagonalFont: DIAGONAL_DEFAULTS.textFont,
    diagonalTextSize: String(DIAGONAL_DEFAULTS.textSize),
    diagonalHeight: String(DIAGONAL_DEFAULTS.height),
    diagonalAngle: String(DIAGONAL_DEFAULTS.angle),
    diagonalDistance: String(DIAGONAL_DEFAULTS.distanceFromCorner),
  };
}

/** A stored px length as the editor shows it: `"32px"`, `"32"` and `32` all show `32`. */
const lengthText = (value: string | number | undefined, fallback: number) =>
  value === undefined || value === '' ? String(fallback) : String(value).trim().replace(/px$/i, '');

const DIAGONAL_CORNERS: readonly BadgeCorner[] = ['top-right', 'top-left', 'bottom-right', 'bottom-left'];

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
  if (act.type === 'diagonal_banner') {
    const color = act.color || DIAGONAL_DEFAULTS.color;
    const textColor = act.textColor || DIAGONAL_DEFAULTS.textColor;
    return {
      ...base,
      actionType: 'diagonal_banner',
      actionPredicate: predicate,
      diagonalCorner: DIAGONAL_CORNERS.includes(act.corner as BadgeCorner)
        ? (act.corner as BadgeCorner)
        : DIAGONAL_DEFAULTS.corner,
      diagonalText: act.content || act.text || '',
      diagonalColor: color,
      diagonalColorPicker: colorToHex(color),
      diagonalTextColor: textColor,
      diagonalTextColorPicker: colorToHex(textColor),
      diagonalOpacity: String(act.opacity ?? DIAGONAL_DEFAULTS.opacity),
      diagonalFont: act.textFont || act.font || DIAGONAL_DEFAULTS.textFont,
      diagonalTextSize: lengthText(act.textSize, DIAGONAL_DEFAULTS.textSize),
      diagonalHeight: lengthText(act.height, DIAGONAL_DEFAULTS.height),
      diagonalAngle: String(act.angle ?? DIAGONAL_DEFAULTS.angle),
      diagonalDistance: lengthText(act.distanceFromCorner, DIAGONAL_DEFAULTS.distanceFromCorner),
      diagonalStored: {
        angle: act.angle,
        height: act.height,
        distanceFromCorner: act.distanceFromCorner,
        textSize: act.textSize,
      },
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

/** The Save Action error for empty Badge Text (corner-badges spec §1.7). */
export const BADGE_TEXT_REQUIRED = 'Badge text is required';

const toOpacity = (value: string) => Math.min(1, Math.max(0, (parseFloat(value) || 100) / 100));
const toPx = (value: string, fallback: string) =>
  value.trim() ? `${value.trim().replace(/px$/, '')}px` : fallback;

type Checked<T> = { ok: true; value: T } | { ok: false; error: string };

/**
 * A px length field of the diagonal banner. An unchanged stored value is kept as stored.
 * `min` is the smallest allowed number; `exclusive` makes it a strict limit.
 */
function diagonalLength(
  typed: string,
  stored: string | number | undefined,
  fallback: number,
  label: string,
  exclusive: boolean,
): Checked<string | number> {
  const text = typed.trim().replace(/px$/i, '');
  if (stored !== undefined && stored !== '' && lengthText(stored, fallback) === text) return { ok: true, value: stored };
  if (!text) return { ok: true, value: `${fallback}px` };
  const n = Number(text);
  if (!Number.isFinite(n) || (exclusive ? n <= 0 : n < 0)) {
    return { ok: false, error: exclusive ? `${label} must be more than 0` : `${label} must be 0 or more` };
  }
  return { ok: true, value: `${n}px` };
}

function diagonalAngle(typed: string, stored: number | undefined): Checked<number> {
  const text = typed.trim();
  if (stored !== undefined && String(stored) === text) return { ok: true, value: stored };
  if (!text) return { ok: true, value: DIAGONAL_DEFAULTS.angle };
  const n = Number(text);
  if (!Number.isFinite(n) || n < 0 || n > 90) return { ok: false, error: 'Angle must be between 0 and 90' };
  return { ok: true, value: n };
}

function buildDiagonalBanner(d: ActionDraft): BuildActionResult {
  const text = d.diagonalText.trim();
  if (!text) return { ok: false, error: 'Banner text is required' };
  const stored = d.diagonalStored ?? {};
  const angle = diagonalAngle(d.diagonalAngle, stored.angle);
  if (!angle.ok) return angle;
  const height = diagonalLength(d.diagonalHeight, stored.height, DIAGONAL_DEFAULTS.height, 'Height', true);
  if (!height.ok) return height;
  const distance = diagonalLength(
    d.diagonalDistance,
    stored.distanceFromCorner,
    DIAGONAL_DEFAULTS.distanceFromCorner,
    'Distance from corner',
    false,
  );
  if (!distance.ok) return distance;
  const textSize = diagonalLength(d.diagonalTextSize, stored.textSize, DIAGONAL_DEFAULTS.textSize, 'Text size', true);
  if (!textSize.ok) return textSize;
  const opacity = Number(d.diagonalOpacity);
  return {
    ok: true,
    action: {
      type: 'diagonal_banner',
      corner: d.diagonalCorner,
      content: text,
      color: d.diagonalColor.trim() || DIAGONAL_DEFAULTS.color,
      textColor: d.diagonalTextColor.trim() || DIAGONAL_DEFAULTS.textColor,
      opacity: d.diagonalOpacity.trim() && Number.isFinite(opacity) ? Math.min(1, Math.max(0, opacity)) : 1,
      textFont: d.diagonalFont.trim() || DIAGONAL_DEFAULTS.textFont,
      textSize: String(textSize.value),
      height: height.value,
      angle: angle.value,
      distanceFromCorner: distance.value,
    },
  };
}

/**
 * Builds the action that the draft describes, with its trimmed predicate.
 * The predicate itself is validated by the caller, which knows the declared variables.
 */
export function buildActionFromDraft(d: ActionDraft): BuildActionResult {
  if (d.conditionError) return { ok: false, error: d.conditionError };
  let body: Action;
  if (d.actionType === 'diagonal_banner') {
    const built = buildDiagonalBanner(d);
    if (!built.ok) return built;
    body = built.action;
  } else if (d.actionType === 'banner') {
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
    if (!text) return { ok: false, error: BADGE_TEXT_REQUIRED };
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
    case 'diagonal_banner':
      return {
        badgeClass: 'badge-red',
        label: 'Diagonal Banner',
        description: 'Renders a diagonal strip with text across the selected corner of the viewport. It never blocks clicks.',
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

type ColorField =
  | 'outlineColor'
  | 'bannerColor'
  | 'bannerTextColor'
  | 'tabColor'
  | 'badgeColor'
  | 'diagonalColor'
  | 'diagonalTextColor';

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
