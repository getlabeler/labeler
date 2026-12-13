/** Grace period (ms) before a hover-opened tooltip closes after the pointer leaves. */
export const INFO_TOOLTIP_HOVER_CLOSE_DELAY_MS = 180;

export interface InfoTooltipState {
  isOpen: boolean;
  isPinned: boolean;
}

export type InfoTooltipEvent =
  | { type: 'pointer_enter' }
  | { type: 'pointer_leave_elapsed'; focusInside: boolean }
  | { type: 'focus_enter' }
  | { type: 'focus_leave'; pointerInside: boolean }
  | { type: 'trigger_activate' }
  | { type: 'outside_click' }
  | { type: 'escape' }
  | { type: 'external_close' };

export function initialInfoTooltipState(defaultOpen = false): InfoTooltipState {
  return { isOpen: defaultOpen, isPinned: defaultOpen };
}

/**
 * Pure state transitions for InfoTooltip (specs/06-user-interface/variable-syntax-help/spec.md §1.3).
 *
 * - Hover and focus open the tooltip temporarily (`isPinned: false`).
 * - Activating the trigger pins it open (`isPinned: true`), even if hover or focus already opened it.
 * - Activating the trigger while pinned closes it.
 * - Escape, outside click, and another tooltip opening always close it and clear pinning.
 */
export function reduceInfoTooltip(
  state: InfoTooltipState,
  event: InfoTooltipEvent,
): InfoTooltipState {
  switch (event.type) {
    case 'pointer_enter':
    case 'focus_enter':
      if (state.isOpen) return state;
      return { isOpen: true, isPinned: state.isPinned };

    case 'pointer_leave_elapsed':
      if (!state.isOpen || state.isPinned || event.focusInside) return state;
      return { isOpen: false, isPinned: false };

    case 'focus_leave':
      if (!state.isOpen || state.isPinned || event.pointerInside) return state;
      return { isOpen: false, isPinned: false };

    case 'trigger_activate':
      if (state.isPinned) {
        return { isOpen: false, isPinned: false };
      }
      return { isOpen: true, isPinned: true };

    case 'outside_click':
    case 'escape':
    case 'external_close':
      if (!state.isOpen && !state.isPinned) return state;
      return { isOpen: false, isPinned: false };
  }
}
