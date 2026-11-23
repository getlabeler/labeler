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
      setIsOpen(open);
      onOpenChange?.(open);
    },
    [onOpenChange]
  );

  const closeMenu = useCallback(() => {
    hoverOpenRef.current = false;
    setMenuOpen(false);
  }, [setMenuOpen]);

  useEffect(() => () => {
    if (closeTimerRef.current !== null) clearTimeout(closeTimerRef.current);
  }, []);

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

  const handleTriggerClick = () => {
    cancelHoverClose();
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
      if (event.key === 'Escape') closeMenu();
    };
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [isOpen, closeMenu]);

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
    >
      <button
        type="button"
        className="ellipsis-menu-btn"
        onClick={(e) => {
          e.stopPropagation();
          handleTriggerClick();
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
          role="menu"
          aria-label={ariaLabel}
          onClick={(e) => e.stopPropagation()}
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
