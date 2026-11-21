import { useState, useRef, useEffect, useCallback } from 'react';

export interface EllipsisMenuOption {
  label: string;
  onClick: () => void;
}

interface EllipsisMenuProps {
  options: EllipsisMenuOption[];
  className?: string;
  /** Accessible label for the trigger button (default: "Actions") */
  ariaLabel?: string;
  testId?: string;
}

export function EllipsisMenu({
  options,
  className = '',
  ariaLabel = 'Actions',
  testId,
}: EllipsisMenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const closeMenu = useCallback(() => setIsOpen(false), []);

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

  const handleOptionClick = (onClick: () => void) => {
    onClick();
    closeMenu();
  };

  const containerClassName = [
    'ellipsis-menu',
    className.trim(),
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div ref={menuRef} className={containerClassName}>
      <button
        type="button"
        className="ellipsis-menu-btn"
        onClick={() => setIsOpen(!isOpen)}
        aria-expanded={isOpen}
        aria-haspopup="menu"
        aria-label={ariaLabel}
        data-testid={testId}
      >
        ⋮
      </button>
      {isOpen && options.length > 0 && (
        <div
          className="ellipsis-menu-dropdown"
          role="menu"
          aria-label={ariaLabel}
        >
          {options.map(({ label, onClick }, index) => (
            <button
              key={`${label}-${index}`}
              type="button"
              className="ellipsis-menu-option"
              role="menuitem"
              data-testid={`menu-item-${label.toLowerCase()}`}
              onClick={() => handleOptionClick(onClick)}
            >
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
