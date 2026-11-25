import type { Action } from '../../schema/configuration';

/** Action type badge text (multiple-actions spec §3), also used in the row label. */
export function getActionTypeLabel(action: Action): string {
  if (action.type === 'page_border' || action.type === 'border') return 'Page Border';
  if (action.type === 'banner') return action.position === 'bottom' ? 'Bottom Banner' : 'Top Banner';
  if (action.type === 'tab' || action.type === 'tab_title') return 'Tab Title';
  if (action.type === 'corner_badge' || action.type === 'badge') return 'Corner Badge';
  if (action.type === 'diagonal_banner') return 'Diagonal Banner';
  return action.type;
}
