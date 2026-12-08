import { useState, useRef, useEffect, useCallback } from 'react';

export interface EllipsisMenuOption {
  label: string;
  onClick: () => void;
  variant?: 'default' | 'danger';
  icon?: React.ReactNode;
  disabled?: boolean;
  testId?: string;
}

export interface EllipsisMenuProps {
  options: EllipsisMenuOption[];
  className?: string;
  /** Accessible label for the trigger button (default: "Actions") */
  ariaLabel?: string;
  testId?: string;
  /** Alignment of the dropdown box relative to trigger button (default: "right") */
  align?: 'left' | 'right';
  /** Initial open state (useful for previewing stories) */
  defaultOpen?: boolean;
  /** Callback fired when menu open state changes */
  onOpenChange?: (isOpen: boolean) => void;
  /** Content of the trigger button (default: the "⋮" glyph). */
  trigger?: React.ReactNode;
  /**
   * Also open the menu when the pointer rests on the trigger, and close it when the
   * pointer leaves the trigger and the dropdown. A click pins the menu open.
   */
  openOnHover?: boolean;
}

/** Time the pointer may spend outside the menu before a hover-opened menu closes. */
export const HOVER_CLOSE_DELAY_MS = 200;

/** The one open menu on the page. Opening a menu closes the previous one. */
let openMenuCloser: { current: (() => void) | null } | null = null;

const menuItems = (root: HTMLElement | null) =>
  Array.from(root?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)') ?? []);

export function EllipsisMenu({
  options,
  className = '',
  ariaLabel = 'Actions',
  testId,
  align = 'right',
  defaultOpen = false,
  onOpenChange,
  trigger = '⋮',
  openOnHover = false,
}: EllipsisMenuProps) {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  /** Set when the keyboard opened the menu, so the first item gets focus after it renders. */
  const focusFirstItemRef = useRef(false);
  const selfCloserRef = useRef<(() => void) | null>(null);
  /** True while the menu is open only because of hover. A click or keyboard open pins it. */
  const hoverOpenRef = useRef(false);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancelHoverClose = () => {
    if (closeTimerRef.current !== null) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const setMenuOpen = useCallback(
    (open: boolean) => {
      if (open) {
        if (openMenuCloser && openMenuCloser !== selfCloserRef) openMenuCloser.current?.();
        openMenuCloser = selfCloserRef;
      } else if (openMenuCloser === selfCloserRef) {
        openMenuCloser = null;
      }
      setIsOpen(open);
      onOpenChange?.(open);
    },
    [onOpenChange]
  );

  const closeMenu = useCallback(() => {
    hoverOpenRef.current = false;
    setMenuOpen(false);
  }, [setMenuOpen]);

  useEffect(() => {
    selfCloserRef.current = closeMenu;
  }, [closeMenu]);

  useEffect(() => () => {
    if (closeTimerRef.current !== null) clearTimeout(closeTimerRef.current);
    if (openMenuCloser === selfCloserRef) openMenuCloser = null;
  }, []);

  useEffect(() => {
    if (isOpen && focusFirstItemRef.current) {
      focusFirstItemRef.current = false;
      menuItems(dropdownRef.current)[0]?.focus();
    }
  }, [isOpen]);

  const handleMouseEnter = () => {
    if (!openOnHover) return;
    cancelHoverClose();
    if (!isOpen) {
      hoverOpenRef.current = true;
      setMenuOpen(true);
    }
  };

  const handleMouseLeave = () => {
    if (!openOnHover || !hoverOpenRef.current) return;
    cancelHoverClose();
    closeTimerRef.current = setTimeout(() => {
      closeTimerRef.current = null;
      if (hoverOpenRef.current) closeMenu();
    }, HOVER_CLOSE_DELAY_MS);
  };

  const handleTriggerClick = (fromKeyboard: boolean) => {
    cancelHoverClose();
    if (fromKeyboard && !isOpen) focusFirstItemRef.current = true;
    if (isOpen && hoverOpenRef.current) {
      // The pointer opened the menu; the click keeps it open until a choice, Escape or an outside click.
      hoverOpenRef.current = false;
      return;
    }
    if (isOpen) {
      closeMenu();
    } else {
      hoverOpenRef.current = false;
      setMenuOpen(true);
    }
  };

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        closeMenu();
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [closeMenu]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      // This Escape is used: views that close on Escape (for example the Paste
      // Configuration View) check defaultPrevented and stay open.
      event.preventDefault();
      // Focus was on an item that is about to disappear: give it back to the trigger.
      const focusWasInside = menuRef.current?.contains(document.activeElement) ?? false;
      closeMenu();
      if (focusWasInside) triggerRef.current?.focus();
    };
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [isOpen, closeMenu]);

  /** Arrow keys, Home and End move focus between the items (WAI-ARIA menu button pattern). */
  const handleMenuKeyDown = (event: React.KeyboardEvent) => {
    const items = menuItems(dropdownRef.current);
    if (items.length === 0) return;
    const current = items.indexOf(document.activeElement as HTMLButtonElement);
    const next =
      event.key === 'ArrowDown' ? (current + 1) % items.length
      : event.key === 'ArrowUp' ? (current - 1 + items.length) % items.length
      : event.key === 'Home' ? 0
      : event.key === 'End' ? items.length - 1
      : null;
    if (next === null) return;
    event.preventDefault();
    items[next].focus();
  };

  const handleOptionClick = (onClick: () => void, disabled?: boolean) => {
    if (disabled) return;
    onClick();
    closeMenu();
  };

  const containerClassName = ['ellipsis-menu', className.trim()]
    .filter(Boolean)
    .join(' ');

  const dropdownClassName = [
    'ellipsis-menu-dropdown',
    align === 'left' ? 'align-left' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      ref={menuRef}
      className={containerClassName}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onBlur={(e) => {
        // Tab moved focus out of the trigger and the items: close the menu.
        const next = e.relatedTarget as Node | null;
        if (isOpen && next && !e.currentTarget.contains(next)) closeMenu();
      }}
    >
      <button
        type="button"
        ref={triggerRef}
        className="ellipsis-menu-btn"
        onClick={(e) => {
          e.stopPropagation();
          // detail is 0 when Enter or Space activated the button.
          handleTriggerClick(e.detail === 0);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' && isOpen) {
            e.preventDefault();
            menuItems(dropdownRef.current)[0]?.focus();
          }
        }}
        aria-expanded={isOpen}
        aria-haspopup="menu"
        aria-label={ariaLabel}
        data-testid={testId}
      >
        {trigger}
      </button>
      {isOpen && options.length > 0 && (
        <div
          className={dropdownClassName}
          ref={dropdownRef}
          role="menu"
          aria-label={ariaLabel}
          onClick={(e) => e.stopPropagation()}
          onKeyDown={handleMenuKeyDown}
        >
          {options.map(({ label, onClick, variant, icon, disabled, testId: optionTestId }, index) => {
            const isDanger = variant === 'danger' || label.toLowerCase() === 'delete';
            const optionClassName = [
              'ellipsis-menu-option',
              isDanger ? 'ellipsis-menu-option--danger' : '',
            ]
              .filter(Boolean)
              .join(' ');

            return (
              <button
                key={`${label}-${index}`}
                type="button"
                className={optionClassName}
                role="menuitem"
                disabled={disabled}
                data-testid={optionTestId || `menu-item-${label.toLowerCase()}`}
                onClick={() => handleOptionClick(onClick, disabled)}
              >
                {icon && <span className="ellipsis-menu-icon">{icon}</span>}
                {label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
