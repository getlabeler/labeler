import React from 'react';

export type ActionChipType = 'banner' | 'border' | 'corner-badge' | 'diagonal-banner' | 'tab-title';

/** One action as shown in a chip strip on configuration cards. */
export interface ActionSummary {
  type: ActionChipType;
  isConditional?: boolean;
  result?: boolean;
  label?: string;
}

export interface ActionChipProps {
  type: ActionChipType;
  label?: string;
  isConditional?: boolean;
  result?: boolean;
  className?: string;
  testId?: string;
  onClick?: () => void;
}

const defaultTypeLabels: Record<ActionChipType, string> = {
  banner: 'Banner',
  border: 'Border',
  'corner-badge': 'Corner Badge',
  'diagonal-banner': 'Diagonal Banner',
  'tab-title': 'Tab Title',
};

export const ActionChip: React.FC<ActionChipProps> = ({
  type,
  label,
  isConditional = false,
  result,
  className = '',
  testId,
  onClick,
}) => {
  const displayLabel = label ?? defaultTypeLabels[type];
  const resultClass = result === true ? 'is-true' : result === false ? 'is-false' : '';

  return (
    <span
      className={`action-chip-badge action-chip-badge--${type} ${resultClass} ${className}`.trim()}
      data-testid={testId || `action-chip-${type}`}
      onClick={onClick}
      style={{ cursor: onClick ? 'pointer' : 'default' }}
    >
      <span className="action-chip__indicator">
        {isConditional ? '⚡' : '●'}
      </span>
      <span className="action-chip__label">{displayLabel}</span>
      {isConditional && result !== undefined && (
        <span className="action-chip__result">
          {result ? '✓' : '✕'}
        </span>
      )}
    </span>
  );
};
