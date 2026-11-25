import type { Action } from '../../schema/configuration';
import type { ActionChipType } from '../atoms/ActionChip';
import type { ActionThumbnailProps, ThumbnailCorner } from '../atoms/ActionThumbnail';
import { DIAGONAL_DEFAULTS, resolveDiagonalSettings } from '../../engine/actions/diagonal-banner';

/**
 * Display helpers for an action card. They are in a plain .ts file, so that
 * component files export only components (react-refresh/only-export-components).
 */
export function getActionChipType(actionType: string): ActionChipType {
  if (actionType === 'page_border' || actionType === 'border') return 'border';
  if (actionType === 'banner') return 'banner';
  if (actionType === 'tab' || actionType === 'tab_title') return 'tab-title';
  if (actionType === 'diagonal_banner') return 'diagonal-banner';
  return 'corner-badge';
}

export function getActionColor(action: Action): string {
  if (action.color) return action.color;
  if (action.type === 'banner') return '#dc2626';
  if (action.type === 'tab' || action.type === 'tab_title') return '#06b6d4';
  if (action.type === 'corner_badge' || action.type === 'badge') return '#b71c1c';
  if (action.type === 'diagonal_banner') return DIAGONAL_DEFAULTS.color;
  return '#ff0000';
}

export function getActionSummary(action: Action): string {
  if (action.type === 'page_border' || action.type === 'border') {
    const width = action.width || '4px';
    const style = action.style || 'solid';
    const parts = [`${width} ${style}`];
    if (action.pulse) {
      parts.push(`pulse: ${action.pulseDuration || 3}s`);
    }
    if (action.flash) {
      parts.push('flash');
    }
    return parts.join(', ');
  }
  if (action.type === 'banner') {
    const pos = action.position === 'bottom' ? 'Bottom banner' : 'Top banner';
    const text = action.content || action.text || '';
    return `${pos}: '${text}'`;
  }
  if (action.type === 'tab' || action.type === 'tab_title') {
    const mode = action.mode || 'replace';
    const modeLabel = mode.charAt(0).toUpperCase() + mode.slice(1);
    const text = action.text || action.content || '';
    return `${modeLabel}: '${text}'`;
  }
  if (action.type === 'corner_badge' || action.type === 'badge') {
    const corner = action.corner || action.position || 'top-right';
    const text = action.text || action.content || '';
    return `Corner badge (${corner}): '${text}'`;
  }
  if (action.type === 'diagonal_banner') {
    // The resolved corner and angle, as drawn on the page; no warnings in the side panel.
    const { corner, angle } = resolveDiagonalSettings(action, false);
    return `Diagonal banner (${corner}, ${angle}°): '${action.content || action.text || ''}'`;
  }
  return action.text || action.content || action.type;
}

const CORNERS: readonly ThumbnailCorner[] = ['top-left', 'top-right', 'bottom-left', 'bottom-right'];

/** What the action card's thumbnail draws. Legacy type names map to the editor types. */
export function getActionThumbnail(action: Action): Omit<ActionThumbnailProps, 'testId'> {
  const color = getActionColor(action);
  if (action.type === 'banner') {
    return { kind: 'banner', color, position: action.position === 'bottom' ? 'bottom' : 'top' };
  }
  if (action.type === 'tab' || action.type === 'tab_title') return { kind: 'tab_title', color };
  if (action.type === 'corner_badge' || action.type === 'badge') {
    const corner = (action.corner || action.position || 'top-right') as ThumbnailCorner;
    return { kind: 'corner_badge', color, corner: CORNERS.includes(corner) ? corner : 'top-right' };
  }
  if (action.type === 'diagonal_banner') {
    const { corner, angle } = resolveDiagonalSettings(action, false);
    return { kind: 'diagonal_banner', color, corner, angle };
  }
  return { kind: 'page_border', color };
}
