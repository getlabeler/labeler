import type { Action } from '../../schema/configuration';

/** Action type badge text (multiple-actions spec §3), also used in the row label. */
export function getActionTypeLabel(action: Action): string {
  switch (action.type) {
    case 'page-border':
      return 'Page Border';
    case 'banner':
      return action.position === 'bottom' ? 'Bottom Banner' : 'Top Banner';
    case 'browser-tab':
      return 'Tab Title';
    case 'corner-badge':
      return 'Corner Badge';
    case 'diagonal-banner':
      return 'Diagonal Banner';
  }
}
