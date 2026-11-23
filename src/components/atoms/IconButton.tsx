import React from 'react';

export type IconButtonVariant = 'add' | 'danger' | 'neutral';

export interface IconButtonProps {
  /** The icon to show. Use an icon from `./Icons`. */
  icon: React.ReactNode;
  /** Accessible name and tooltip. An icon-only button must have one. */
  label: string;
  onClick: () => void;
  variant?: IconButtonVariant;
  disabled?: boolean;
  testId?: string;
  className?: string;
}

/**
 * A square, icon-only button. The label becomes `aria-label` and `title`,
 * so screen readers and hover tooltips get the same text.
 */
export const IconButton: React.FC<IconButtonProps> = ({
  icon,
  label,
  onClick,
  variant = 'neutral',
  disabled = false,
  testId,
  className = '',
}) => (
  <button
    type="button"
    className={`btn-icon btn-icon-${variant} ${className}`.trim()}
    onClick={onClick}
    disabled={disabled}
    aria-label={label}
    title={label}
    data-testid={testId}
  >
    {icon}
  </button>
);
