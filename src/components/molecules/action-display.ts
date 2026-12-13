import type { Action } from '../../schema/configuration';
import { ACTION_DEFAULTS, isBadgeCorner } from '../../schema/values';
import type { ActionChipType } from '../atoms/ActionChip';
import type { ActionThumbnailProps } from '../atoms/ActionThumbnail';

const TAB_FALLBACK_COLOR = '#06b6d4';

/**
 * Display helpers for an action card. They are in a plain .ts file, so that
 * component files export only components (react-refresh/only-export-components).
 */
export function getActionChipType(actionType: Action['type'] | string): ActionChipType {
  switch (actionType) {
    case 'page-border':
      return 'border';
    case 'banner':
      return 'banner';
    case 'browser-tab':
      return 'tab-title';
    case 'diagonal-banner':
      return 'diagonal-banner';
    default:
      return 'corner-badge';
  }
}

export function getActionColor(action: Action): string {
  if (action.color) return action.color;
  switch (action.type) {
    case 'banner':
      return ACTION_DEFAULTS.banner.color;
    case 'browser-tab':
      return TAB_FALLBACK_COLOR;
    case 'corner-badge':
      return ACTION_DEFAULTS['corner-badge'].color;
    case 'diagonal-banner':
      return ACTION_DEFAULTS['diagonal-banner'].color;
    case 'page-border':
      return ACTION_DEFAULTS['page-border'].color;
  }
}

export function getActionSummary(action: Action): string {
  switch (action.type) {
    case 'page-border': {
      const width = action.width ?? ACTION_DEFAULTS['page-border'].width;
      const style = action.style ?? ACTION_DEFAULTS['page-border'].style;
      const parts = [`${width}px ${style}`];
      if (action.pulse) {
        parts.push(`pulse: ${action.pulseDuration ?? ACTION_DEFAULTS['page-border'].pulseDuration}s`);
      }
      if (action.flash) {
        parts.push('flash');
      }
      return parts.join(', ');
    }
    case 'banner': {
      const pos = action.position === 'bottom' ? 'Bottom banner' : 'Top banner';
      return `${pos}: '${action.text}'`;
    }
    case 'browser-tab': {
      const mode = action.mode ?? ACTION_DEFAULTS['browser-tab'].mode;
      const modeLabel = mode.charAt(0).toUpperCase() + mode.slice(1);
      return `${modeLabel}: '${action.text}'`;
    }
    case 'corner-badge': {
      const corner = isBadgeCorner(action.corner) ? action.corner : ACTION_DEFAULTS['corner-badge'].corner;
      return `Corner badge (${corner}): '${action.text}'`;
    }
    case 'diagonal-banner': {
      const corner = isBadgeCorner(action.corner) ? action.corner : ACTION_DEFAULTS['diagonal-banner'].corner;
      const angle =
        typeof action.angle === 'number' && Number.isFinite(action.angle)
          ? Math.min(90, Math.max(0, action.angle))
          : ACTION_DEFAULTS['diagonal-banner'].angle;
      return `Diagonal banner (${corner}, ${angle}°): '${action.text}'`;
    }
  }
}

/** What the action card's thumbnail draws. */
export function getActionThumbnail(action: Action): Omit<ActionThumbnailProps, 'testId'> {
  const color = getActionColor(action);
  switch (action.type) {
    case 'banner':
      return { kind: 'banner', color, position: action.position === 'bottom' ? 'bottom' : 'top' };
    case 'browser-tab':
      return { kind: 'browser-tab', color };
    case 'corner-badge': {
      const corner = isBadgeCorner(action.corner) ? action.corner : ACTION_DEFAULTS['corner-badge'].corner;
      return { kind: 'corner-badge', color, corner };
    }
    case 'diagonal-banner': {
      const corner = isBadgeCorner(action.corner) ? action.corner : ACTION_DEFAULTS['diagonal-banner'].corner;
      const angle =
        typeof action.angle === 'number' && Number.isFinite(action.angle)
          ? Math.min(90, Math.max(0, action.angle))
          : ACTION_DEFAULTS['diagonal-banner'].angle;
      return { kind: 'diagonal-banner', color, corner, angle };
    }
    case 'page-border':
      return { kind: 'page-border', color };
  }
}
