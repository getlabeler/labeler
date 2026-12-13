import type { Action } from '../../schema/configuration';
import {
  ACTION_DEFAULTS,
  isBadgeCorner,
  type BadgeCorner,
  type BannerPosition,
  type BannerPositionMode,
  type BorderStyle,
  type TabMode,
} from '../../schema/values';
import { colorToHex, hexToRgb } from '../color';

export { colorToHex, hexToRgb };
export type { BadgeCorner };

const TAB_DEFAULT_COLOR = '#06b6d4';
const BANNER_DEFAULT_HEIGHT = 36;

/**
 * The fields of the open action editor (Stage 4). Pure data: no React, no chrome.*.
 * Numbers stay strings while the user types; `buildActionFromDraft` converts them to numbers.
 */
export type ActionDraftType = Action['type'];

let actionIdCounter = 0;

/** Generates a unique non-blank action id for editor-created or cloned actions. */
export function newActionId(now: number = Date.now()): string {
  actionIdCounter = (actionIdCounter + 1) % 1_000_000;
  return `act-${now.toString(36)}-${actionIdCounter.toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export interface ActionDraft {
  /** Preserved action id when editing an existing action; generated on build for new actions. */
  id?: string;
  /** Preserved enabled state when editing (the editor has no on/off switch; card menu owns it). */
  enabled?: boolean;
  actionType: ActionDraftType;
  actionPredicate: string;
  conditionError?: string | null;

  outlineThickness: string;
  outlineColor: string;
  outlineColorPicker: string;
  outlineOpacity: string;
  outlineStyle: BorderStyle;
  outlinePulse: boolean;
  outlinePulseDuration: string;
  outlineFlash: boolean;

  bannerPosition: BannerPosition;
  bannerPositionMode?: BannerPositionMode;
  bannerText: string;
  bannerHeight: string;
  bannerColor: string;
  bannerColorPicker: string;
  bannerOpacity: string;
  bannerTextColor: string;
  bannerTextColorPicker: string;
  bannerFont: string;
  bannerTextSize?: number;

  tabText: string;
  tabMode: TabMode;
  tabColor: string;
  tabColorPicker: string;
  groupTab: boolean;

  badgeCorner: BadgeCorner;
  badgeText: string;
  badgeColor: string;
  badgeColorPicker: string;
  badgeTextColor: string;
  badgeOpacity?: number;
  badgeTextFont?: string;
  badgeTextSize?: number;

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
}

export function createActionDraft(actionType: ActionDraftType = 'page-border'): ActionDraft {
  const border = ACTION_DEFAULTS['page-border'];
  const banner = ACTION_DEFAULTS.banner;
  const tab = ACTION_DEFAULTS['browser-tab'];
  const badge = ACTION_DEFAULTS['corner-badge'];
  const diagonal = ACTION_DEFAULTS['diagonal-banner'];

  return {
    actionType,
    actionPredicate: '',
    conditionError: null,
    outlineThickness: String(border.width),
    outlineColor: border.color,
    outlineColorPicker: colorToHex(border.color),
    outlineOpacity: String(Math.round(border.opacity * 100)),
    outlineStyle: border.style,
    outlinePulse: border.pulse,
    outlinePulseDuration: String(border.pulseDuration),
    outlineFlash: border.flash,
    bannerPosition: banner.position,
    bannerText: '',
    bannerHeight: String(BANNER_DEFAULT_HEIGHT),
    bannerColor: banner.color,
    bannerColorPicker: colorToHex(banner.color),
    bannerOpacity: String(Math.round(banner.opacity * 100)),
    bannerTextColor: banner.textColor,
    bannerTextColorPicker: colorToHex(banner.textColor),
    bannerFont: banner.textFont,
    tabText: '',
    tabMode: tab.mode,
    tabColor: TAB_DEFAULT_COLOR,
    tabColorPicker: TAB_DEFAULT_COLOR,
    groupTab: tab.groupTab,
    badgeCorner: badge.corner,
    badgeText: '',
    badgeColor: badge.color,
    badgeColorPicker: colorToHex(badge.color),
    badgeTextColor: badge.textColor,
    diagonalCorner: diagonal.corner,
    diagonalText: '',
    diagonalColor: diagonal.color,
    diagonalColorPicker: colorToHex(diagonal.color),
    diagonalTextColor: diagonal.textColor,
    diagonalTextColorPicker: colorToHex(diagonal.textColor),
    diagonalOpacity: String(diagonal.opacity),
    diagonalFont: diagonal.textFont,
    diagonalTextSize: String(diagonal.textSize),
    diagonalHeight: String(diagonal.height),
    diagonalAngle: String(diagonal.angle),
    diagonalDistance: String(diagonal.distanceFromCorner),
  };
}

const percent = (opacity: number | undefined) =>
  opacity !== undefined ? String(Math.round(opacity * 100)) : '100';

/** Opens a stored canonical v1 action in the editor. Fields of other action types keep their defaults. */
export function draftFromAction(act: Action): ActionDraft {
  const base = createActionDraft(act.type);
  const predicate = typeof act.predicate === 'string' ? act.predicate : '';
  const shared = {
    id: act.id,
    enabled: act.enabled,
    actionPredicate: predicate,
  };

  switch (act.type) {
    case 'banner': {
      const defaults = ACTION_DEFAULTS.banner;
      const color = act.color || defaults.color;
      const textColor = act.textColor || defaults.textColor;
      return {
        ...base,
        ...shared,
        actionType: 'banner',
        bannerPosition: act.position === 'bottom' ? 'bottom' : 'top',
        bannerPositionMode: act.positionMode,
        bannerText: act.text,
        bannerHeight: act.height !== undefined ? String(act.height) : '',
        bannerColor: color,
        bannerColorPicker: colorToHex(color),
        bannerOpacity: percent(act.opacity),
        bannerTextColor: textColor,
        bannerTextColorPicker: colorToHex(textColor),
        bannerFont: act.textFont || defaults.textFont,
        bannerTextSize: act.textSize,
      };
    }
    case 'browser-tab': {
      const defaults = ACTION_DEFAULTS['browser-tab'];
      const color = act.color || TAB_DEFAULT_COLOR;
      return {
        ...base,
        ...shared,
        actionType: 'browser-tab',
        tabText: act.text,
        tabMode: act.mode ?? defaults.mode,
        tabColor: color,
        tabColorPicker: colorToHex(color),
        groupTab: act.groupTab ?? defaults.groupTab,
      };
    }
    case 'diagonal-banner': {
      const defaults = ACTION_DEFAULTS['diagonal-banner'];
      const color = act.color || defaults.color;
      const textColor = act.textColor || defaults.textColor;
      return {
        ...base,
        ...shared,
        actionType: 'diagonal-banner',
        diagonalCorner: isBadgeCorner(act.corner) ? act.corner : defaults.corner,
        diagonalText: act.text,
        diagonalColor: color,
        diagonalColorPicker: colorToHex(color),
        diagonalTextColor: textColor,
        diagonalTextColorPicker: colorToHex(textColor),
        diagonalOpacity: String(act.opacity ?? defaults.opacity),
        diagonalFont: act.textFont || defaults.textFont,
        diagonalTextSize: String(act.textSize ?? defaults.textSize),
        diagonalHeight: String(act.height ?? defaults.height),
        diagonalAngle: String(act.angle ?? defaults.angle),
        diagonalDistance: String(act.distanceFromCorner ?? defaults.distanceFromCorner),
      };
    }
    case 'corner-badge': {
      const defaults = ACTION_DEFAULTS['corner-badge'];
      const color = act.color || defaults.color;
      return {
        ...base,
        ...shared,
        actionType: 'corner-badge',
        badgeCorner: isBadgeCorner(act.corner) ? act.corner : defaults.corner,
        badgeText: act.text,
        badgeColor: color,
        badgeColorPicker: colorToHex(color),
        badgeTextColor: act.textColor || defaults.textColor,
        badgeOpacity: act.opacity,
        badgeTextFont: act.textFont,
        badgeTextSize: act.textSize,
      };
    }
    case 'page-border': {
      const defaults = ACTION_DEFAULTS['page-border'];
      const color = act.color || defaults.color;
      return {
        ...base,
        ...shared,
        actionType: 'page-border',
        outlineThickness: String(act.width ?? defaults.width),
        outlineColor: color,
        outlineColorPicker: colorToHex(color),
        outlineOpacity: percent(act.opacity),
        outlineStyle: act.style ?? defaults.style,
        outlinePulse: act.pulse ?? defaults.pulse,
        outlinePulseDuration: String(act.pulseDuration ?? defaults.pulseDuration),
        outlineFlash: act.flash ?? defaults.flash,
      };
    }
  }
}

export type BuildActionResult = { ok: true; action: Action } | { ok: false; error: string };

/** The Save Action error for empty Badge Text (corner-badges spec §1.7). */
export const BADGE_TEXT_REQUIRED = 'Badge text is required';

const toOpacity = (value: string) => {
  const n = parseFloat(value);
  return Math.min(1, Math.max(0, (Number.isFinite(n) ? n : 100) / 100));
};

const toPositiveNumber = (value: string, fallback: number): number => {
  const trimmed = value.trim();
  if (!trimmed) return fallback;
  const n = Number(trimmed);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

type Checked<T> = { ok: true; value: T } | { ok: false; error: string };

function checkNumericField(
  typed: string,
  fallback: number,
  label: string,
  exclusiveZero: boolean,
): Checked<number> {
  const text = typed.trim();
  if (!text) return { ok: true, value: fallback };
  const n = Number(text);
  if (!Number.isFinite(n) || (exclusiveZero ? n <= 0 : n < 0)) {
    return { ok: false, error: exclusiveZero ? `${label} must be more than 0` : `${label} must be 0 or more` };
  }
  return { ok: true, value: n };
}

function checkDiagonalAngle(typed: string): Checked<number> {
  const text = typed.trim();
  if (!text) return { ok: true, value: ACTION_DEFAULTS['diagonal-banner'].angle };
  const n = Number(text);
  if (!Number.isFinite(n) || n < 0 || n > 90) {
    return { ok: false, error: 'Angle must be between 0 and 90' };
  }
  return { ok: true, value: n };
}

function buildDiagonalBanner(d: ActionDraft, id: string): BuildActionResult {
  const defaults = ACTION_DEFAULTS['diagonal-banner'];
  const text = d.diagonalText.trim();
  if (!text) return { ok: false, error: 'Banner text is required' };
  const angle = checkDiagonalAngle(d.diagonalAngle);
  if (!angle.ok) return angle;
  const height = checkNumericField(d.diagonalHeight, defaults.height, 'Height', true);
  if (!height.ok) return height;
  const distance = checkNumericField(
    d.diagonalDistance,
    defaults.distanceFromCorner,
    'Distance from corner',
    false,
  );
  if (!distance.ok) return distance;
  const textSize = checkNumericField(d.diagonalTextSize, defaults.textSize, 'Text size', true);
  if (!textSize.ok) return textSize;
  const opacity = Number(d.diagonalOpacity);
  return {
    ok: true,
    action: {
      id,
      type: 'diagonal-banner',
      corner: d.diagonalCorner,
      text,
      color: d.diagonalColor.trim() || defaults.color,
      textColor: d.diagonalTextColor.trim() || defaults.textColor,
      opacity: d.diagonalOpacity.trim() && Number.isFinite(opacity) ? Math.min(1, Math.max(0, opacity)) : defaults.opacity,
      textFont: d.diagonalFont.trim() || defaults.textFont,
      textSize: textSize.value,
      height: height.value,
      angle: angle.value,
      distanceFromCorner: distance.value,
    },
  };
}

/**
 * Builds the canonical v1 action that the draft describes, with its `id` and trimmed `predicate`.
 * Preserves stored fields without editor controls (`style` on page-border, `textSize` / `positionMode`
 * on banner, `opacity` / `textFont` / `textSize` on corner-badge).
 * The predicate itself is validated by the caller, which knows the declared variables.
 */
export function buildActionFromDraft(d: ActionDraft): BuildActionResult {
  if (d.conditionError) return { ok: false, error: d.conditionError };
  const id = d.id?.trim() || newActionId();
  let body: Action;

  switch (d.actionType) {
    case 'diagonal-banner': {
      const built = buildDiagonalBanner(d, id);
      if (!built.ok) return built;
      body = built.action;
      break;
    }
    case 'banner': {
      const defaults = ACTION_DEFAULTS.banner;
      const text = d.bannerText.trim();
      if (!text) return { ok: false, error: 'Banner text is required' };
      const heightText = d.bannerHeight.trim();
      const height = heightText !== '' ? toPositiveNumber(heightText, BANNER_DEFAULT_HEIGHT) : undefined;
      body = {
        id,
        type: 'banner',
        position: d.bannerPosition,
        ...(d.bannerPosition === 'top' && d.bannerPositionMode !== undefined
          ? { positionMode: d.bannerPositionMode }
          : {}),
        text,
        ...(height !== undefined ? { height } : {}),
        color: d.bannerColor.trim() || defaults.color,
        opacity: toOpacity(d.bannerOpacity),
        textColor: d.bannerTextColor.trim() || defaults.textColor,
        textFont: d.bannerFont || defaults.textFont,
        ...(d.bannerTextSize !== undefined ? { textSize: d.bannerTextSize } : {}),
      };
      break;
    }
    case 'browser-tab': {
      const text = d.tabText.trim();
      if (!text) return { ok: false, error: 'Tab text is required' };
      body = {
        id,
        type: 'browser-tab',
        text,
        mode: d.tabMode,
        color: d.tabColor.trim() || TAB_DEFAULT_COLOR,
        groupTab: d.groupTab,
      };
      break;
    }
    case 'corner-badge': {
      const defaults = ACTION_DEFAULTS['corner-badge'];
      const text = d.badgeText.trim();
      if (!text) return { ok: false, error: BADGE_TEXT_REQUIRED };
      body = {
        id,
        type: 'corner-badge',
        corner: d.badgeCorner,
        text,
        color: d.badgeColor.trim() || defaults.color,
        textColor: d.badgeTextColor.trim() || defaults.textColor,
        ...(d.badgeOpacity !== undefined ? { opacity: d.badgeOpacity } : {}),
        ...(d.badgeTextFont !== undefined ? { textFont: d.badgeTextFont } : {}),
        ...(d.badgeTextSize !== undefined ? { textSize: d.badgeTextSize } : {}),
      };
      break;
    }
    case 'page-border': {
      const defaults = ACTION_DEFAULTS['page-border'];
      body = {
        id,
        type: 'page-border',
        color: d.outlineColor.trim() || defaults.color,
        width: toPositiveNumber(d.outlineThickness, defaults.width),
        style: d.outlineStyle ?? defaults.style,
        opacity: toOpacity(d.outlineOpacity),
        pulse: d.outlinePulse,
        ...(d.outlinePulse
          ? { pulseDuration: toPositiveNumber(d.outlinePulseDuration, defaults.pulseDuration) }
          : {}),
        flash: d.outlineFlash,
      };
      break;
    }
  }

  const predicate = d.actionPredicate.trim();
  const withPredicate = predicate ? { ...body, predicate } : body;
  const action = d.enabled === false ? { ...withPredicate, enabled: false } : withPredicate;
  return { ok: true, action };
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
    case 'browser-tab':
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
    case 'diagonal-banner':
      return {
        badgeClass: 'badge-red',
        label: 'Diagonal Banner',
        description: 'Renders a diagonal strip with text across the selected corner of the viewport. It never blocks clicks.',
      };
    case 'corner-badge':
      return {
        badgeClass: 'badge-neutral',
        label: 'Corner Badge',
        description: 'Renders a compact badge pinned to the selected corner of the viewport.',
      };
    case 'page-border':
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
 * Sets an action on or off. Off writes `enabled: false`. On removes the key,
 * because a missing `enabled` means on (multiple-actions spec §3, Disabling Actions).
 */
export function withEnabledState(action: Action, enabled: boolean): Action {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { enabled: _ignored, ...rest } = action;
  return enabled ? (rest as Action) : ({ ...rest, enabled: false } as Action);
}
