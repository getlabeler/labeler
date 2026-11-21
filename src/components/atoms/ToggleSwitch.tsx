import React from 'react';

export interface ToggleSwitchProps {
  isConditional: boolean;
  onChange: (isConditional: boolean) => void;
  unconditionalLabel?: string;
  conditionalLabel?: string;
  disabled?: boolean;
  className?: string;
  testId?: string;
}

export const ToggleSwitch: React.FC<ToggleSwitchProps> = ({
  isConditional,
  onChange,
  unconditionalLabel = '⚡ Always Run',
  conditionalLabel = '🌲 Rule Tree (Conditional)',
  disabled = false,
  className = '',
  testId = 'exec-rule-segmented',
}) => {
  return (
    <div
      className={`exec-rule-segmented ${className}`.trim()}
      data-testid={testId}
      role="radiogroup"
      aria-label="Execution Rule Condition"
    >
      <button
        type="button"
        role="radio"
        aria-checked={!isConditional}
        className={`exec-rule-opt ${!isConditional ? 'active' : ''}`.trim()}
        onClick={() => !disabled && onChange(false)}
        disabled={disabled}
        data-testid={`${testId}-always`}
      >
        {unconditionalLabel}
      </button>
      <button
        type="button"
        role="radio"
        aria-checked={isConditional}
        className={`exec-rule-opt ${isConditional ? 'active is-cond' : ''}`.trim()}
        onClick={() => !disabled && onChange(true)}
        disabled={disabled}
        data-testid={`${testId}-conditional`}
      >
        {conditionalLabel}
      </button>
    </div>
  );
};
