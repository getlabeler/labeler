import React from 'react';

export type StatusBadgeVariant = 'winning' | 'shadowed' | 'inactive' | 'matched' | 'skipped';

export interface StatusBadgeProps {
  variant: StatusBadgeVariant;
  label?: string;
  icon?: React.ReactNode;
  order?: number;
  className?: string;
  testId?: string;
}

const defaultLabels: Record<StatusBadgeVariant, (order?: number) => string> = {
  winning: (order) => (order ? `#${order} WINNING ACTIVE` : '#1 WINNING ACTIVE'),
  shadowed: () => '⚠️ SHADOWED',
  inactive: (order) => (order ? `#${order} ORDER` : '#3 ORDER'),
  matched: () => '✅ TRUE',
  skipped: () => '⛔ FALSE',
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  variant,
  label,
  icon,
  order,
  className = '',
  testId,
}) => {
  const displayLabel = label ?? defaultLabels[variant](order);

  return (
    <span
      className={`status-badge status-badge--${variant} ${className}`.trim()}
      data-testid={testId || `status-badge-${variant}`}
      role="status"
    >
      {icon && <span className="status-badge__icon">{icon}</span>}
      <span className="status-badge__label">{displayLabel}</span>
    </span>
  );
};
