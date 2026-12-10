import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  INFO_TOOLTIP_HOVER_CLOSE_DELAY_MS,
  initialInfoTooltipState,
  reduceInfoTooltip,
  type InfoTooltipEvent,
  type InfoTooltipState,
} from './info-tooltip-state';

export interface InfoTooltipProps {
  /** Accessible name for the trigger button (e.g. "Variable syntax help"). */
  ariaLabel: string;
  /** Content shown inside the tooltip popover. */
  children: React.ReactNode;
  /** Content inside the circular trigger button (default: "?"). */
  trigger?: React.ReactNode;
  /** data-testid on the trigger button. */
  triggerTestId?: string;
  /** data-testid on the tooltip popover. */
  tooltipTestId?: string;
  /** Initial open state (useful for Storybook previews). */
  defaultOpen?: boolean;
  /**
   * When true, the popover spans `left: 0; right: 0` of the nearest positioned
   * ancestor (such as `.form-label-row`), directly beneath it.
   */
  fullWidth?: boolean;
  /** Optional extra class name on the wrapper element. */
  className?: string;
}

/** At most one InfoTooltip is open at a time (mirrors EllipsisMenu). */
let openTooltipCloser: { current: (() => void) | null } | null = null;

/**
 * Pure info tooltip atom with hover, keyboard focus, click-to-pin, outside-click,
 * and Escape dismissal (specs/06-user-interface/variable-syntax-help/spec.md §1.2-§1.5).
 */
export const InfoTooltip: React.FC<InfoTooltipProps> = ({
  ariaLabel,
  children,
  trigger = '?',
  triggerTestId,
  tooltipTestId,
  defaultOpen = false,
  fullWidth = false,
  className = '',
}) => {
  const [state, setState] = useState<InfoTooltipState>(() => initialInfoTooltipState(defaultOpen));
  const tooltipId = useId();
  const containerRef = useRef<HTMLSpanElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const selfCloserRef = useRef<(() => void) | null>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pointerInsideRef = useRef(false);
  const suppressNextFocusOpenRef = useRef(false);

  const cancelHoverClose = useCallback(() => {
    if (closeTimerRef.current !== null) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const dispatch = useCallback((event: InfoTooltipEvent) => {
    setState((prev) => reduceInfoTooltip(prev, event));
  }, []);

  const closeExternal = useCallback(() => {
    cancelHoverClose();
    dispatch({ type: 'external_close' });
  }, [cancelHoverClose, dispatch]);

  useEffect(() => {
    selfCloserRef.current = closeExternal;
  }, [closeExternal]);

  // Coordinate single-open instance across all tooltips on the page.
  useEffect(() => {
    if (state.isOpen) {
      if (openTooltipCloser && openTooltipCloser !== selfCloserRef) {
        openTooltipCloser.current?.();
      }
      openTooltipCloser = selfCloserRef;
    } else if (openTooltipCloser === selfCloserRef) {
      openTooltipCloser = null;
    }
  }, [state.isOpen]);

  // Clean up timers and global slot on unmount.
  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      if (openTooltipCloser === selfCloserRef) {
        openTooltipCloser = null;
      }
    };
  }, []);

  // Close on outside click while open.
  useEffect(() => {
    if (!state.isOpen) return;
    const handleMouseDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        cancelHoverClose();
        dispatch({ type: 'outside_click' });
      }
    };
    document.addEventListener('mousedown', handleMouseDown);
    return () => document.removeEventListener('mousedown', handleMouseDown);
  }, [state.isOpen, cancelHoverClose, dispatch]);

  // Close on Escape while open, prevent parent views from closing, and restore focus to trigger.
  useEffect(() => {
    if (!state.isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      cancelHoverClose();
      const activeEl = document.activeElement;
      const focusWasInside = containerRef.current?.contains(activeEl) ?? false;
      dispatch({ type: 'escape' });
      if (focusWasInside && activeEl !== triggerRef.current) {
        suppressNextFocusOpenRef.current = true;
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [state.isOpen, cancelHoverClose, dispatch]);

  const handleMouseEnter = () => {
    pointerInsideRef.current = true;
    cancelHoverClose();
    dispatch({ type: 'pointer_enter' });
  };

  const handleMouseLeave = () => {
    pointerInsideRef.current = false;
    cancelHoverClose();
    closeTimerRef.current = setTimeout(() => {
      closeTimerRef.current = null;
      if (pointerInsideRef.current) return;
      const focusInside = containerRef.current?.contains(document.activeElement) ?? false;
      dispatch({ type: 'pointer_leave_elapsed', focusInside });
    }, INFO_TOOLTIP_HOVER_CLOSE_DELAY_MS);
  };

  const handleFocus = () => {
    if (suppressNextFocusOpenRef.current) {
      suppressNextFocusOpenRef.current = false;
      return;
    }
    cancelHoverClose();
    dispatch({ type: 'focus_enter' });
  };

  const handleBlur = (event: React.FocusEvent<HTMLSpanElement>) => {
    const nextTarget = event.relatedTarget as Node | null;
    if (nextTarget && containerRef.current?.contains(nextTarget)) return;
    dispatch({ type: 'focus_leave', pointerInside: pointerInsideRef.current });
  };

  const handleTriggerClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    cancelHoverClose();
    dispatch({ type: 'trigger_activate' });
  };

  const wrapperClass = [
    'info-tooltip',
    fullWidth ? 'info-tooltip--full-width' : '',
    className.trim(),
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <span
      ref={containerRef}
      className={wrapperClass}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onBlur={handleBlur}
    >
      <button
        ref={triggerRef}
        type="button"
        className="info-tooltip-trigger"
        aria-label={ariaLabel}
        aria-expanded={state.isOpen}
        aria-describedby={state.isOpen ? tooltipId : undefined}
        data-testid={triggerTestId}
        onFocus={handleFocus}
        onClick={handleTriggerClick}
      >
        {trigger}
      </button>
      {state.isOpen && (
        <div
          id={tooltipId}
          role="tooltip"
          className="info-tooltip-popover"
          data-testid={tooltipTestId}
          onClick={(e) => e.stopPropagation()}
        >
          {children}
        </div>
      )}
    </span>
  );
};
