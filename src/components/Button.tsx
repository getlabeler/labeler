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
  /** Extra classes after the variant class, for example `btn-confirm-delete`. */
  className?: string;
  /** The underlying `<button>` (React 19 passes `ref` as a prop), for example to move focus. */
  ref?: React.Ref<HTMLButtonElement>;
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
  className: extraClassName,
  ref,
}) => {
  const variantClassMap: Record<ButtonVariant, string> = {
    primary: 'btn-primary-orange',
    orange: 'btn-primary-orange',
    tool: 'btn-tool',
    dashed: 'btn-tree-add',
    danger: 'btn-remove-subitem',
    icon: 'btn-action-tool',
  };

  const className = [variantClassMap[variant] || 'btn-primary-orange', extraClassName].filter(Boolean).join(' ');

  return (
    <button
      type="button"
      ref={ref}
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
