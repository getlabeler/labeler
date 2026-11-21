import React from 'react';

export interface NotToggleProps {
  active: boolean;
  onChange?: (active: boolean) => void;
  label?: string;
  disabled?: boolean;
  className?: string;
  testId?: string;
  title?: string;
}

export const NotToggle: React.FC<NotToggleProps> = ({
  active,
  onChange,
  label = 'NOT',
  disabled = false,
  className = '',
  testId = 'btn-not-toggle',
  title = 'Invert condition (NOT)',
}) => {
  const handleClick = () => {
    if (!disabled && onChange) {
      onChange(!active);
    }
  };

  return (
    <button
      type="button"
      className={`btn-not-toggle ${active ? 'active' : ''} ${className}`.trim()}
      onClick={handleClick}
      disabled={disabled}
      data-testid={testId}
      aria-pressed={active}
      title={title}
    >
      {label}
    </button>
  );
};
