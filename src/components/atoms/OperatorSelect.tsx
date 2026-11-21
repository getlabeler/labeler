import React from 'react';

export type LogicalOperator = 'AND' | 'OR' | 'XOR';

export interface OperatorSelectProps {
  value: LogicalOperator | string;
  onChange: (value: LogicalOperator) => void;
  disabled?: boolean;
  showDescription?: boolean;
  className?: string;
  testId?: string;
}

export const OperatorSelect: React.FC<OperatorSelectProps> = ({
  value,
  onChange,
  disabled = false,
  showDescription = false,
  className = '',
  testId = 'tree-op-select',
}) => {
  const normalizedValue = (value.toUpperCase() as LogicalOperator) || 'AND';
  const colorClass = `tree-op-select--${normalizedValue.toLowerCase()}`;

  const handleChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    onChange(e.target.value as LogicalOperator);
  };

  return (
    <select
      className={`tree-op-select ${colorClass} ${className}`.trim()}
      value={normalizedValue}
      onChange={handleChange}
      disabled={disabled}
      data-testid={testId}
      aria-label="Logical Operator"
    >
      <option value="AND">
        {showDescription ? 'AND (All true)' : 'AND'}
      </option>
      <option value="OR">
        {showDescription ? 'OR (Any true)' : 'OR'}
      </option>
      <option value="XOR">
        {showDescription ? 'XOR (Exclusive OR)' : 'XOR'}
      </option>
    </select>
  );
};
