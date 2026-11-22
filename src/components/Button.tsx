import React from 'react';

export type ButtonVariant = 'primary' | 'orange' | 'tool' | 'dashed' | 'danger' | 'icon';

export interface ButtonProps {
  text?: string;
  children?: React.ReactNode;
  onClick?: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  testId?: string;
  style?: React.CSSProperties;
  title?: string;
  ariaLabel?: string;
}

export const Button: React.FC<ButtonProps> = ({
  text,
  children,
  onClick,
  variant = 'orange',
  disabled = false,
  testId,
  style,
  title,
  ariaLabel,
}) => {
  const variantClassMap: Record<ButtonVariant, string> = {
    primary: 'btn-primary-orange',
    orange: 'btn-primary-orange',
    tool: 'btn-tool',
    dashed: 'btn-tree-add',
    danger: 'btn-remove-subitem',
    icon: 'btn-action-tool',
  };

  const className = variantClassMap[variant] || 'btn-primary-orange';

  return (
    <button
      type="button"
      className={className}
      onClick={onClick}
      disabled={disabled}
      data-testid={testId}
      style={style}
      title={title}
      aria-label={ariaLabel || title}
    >
      {children || text}
    </button>
  );
};
