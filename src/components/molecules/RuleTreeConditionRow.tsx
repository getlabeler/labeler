import React from 'react';
import { NotToggle } from '../atoms/NotToggle';

export type ConditionOperator = '==' | '!=' | 'contains' | 'starts-with' | 'regex';

export interface ConditionData {
  id?: string;
  variable: string;
  operator: ConditionOperator;
  value: string;
  isNot?: boolean;
}

export interface RuleTreeConditionRowProps {
  condition: ConditionData;
  availableVariables?: string[];
  onChange: (updated: ConditionData) => void;
  onRemove: () => void;
  error?: string;
  disabled?: boolean;
  className?: string;
  testId?: string;
}

export const RuleTreeConditionRow: React.FC<RuleTreeConditionRowProps> = ({
  condition,
  availableVariables = ['$ROLE', '$ENV', '$DEBUG_MODE', '$CLUSTER', '$TENANT'],
  onChange,
  onRemove,
  error,
  disabled = false,
  className = '',
  testId = 'tree-cond-row',
}) => {
  const handleVariableChange = (val: string) => {
    onChange({ ...condition, variable: val });
  };

  const handleOperatorChange = (val: ConditionOperator) => {
    onChange({ ...condition, operator: val });
  };

  const handleValueChange = (val: string) => {
    onChange({ ...condition, value: val });
  };

  const handleNotToggle = (isNot: boolean) => {
    onChange({ ...condition, isNot });
  };

  return (
    <div className={`tree-cond-row-wrapper ${className}`.trim()} data-testid={testId}>
      <div className="tree-cond-row">
        {/* 1. Variable Select */}
        <select
          className={`tree-input tree-input-mono ${error ? 'is-invalid' : ''}`.trim()}
          value={condition.variable}
          onChange={(e) => handleVariableChange(e.target.value)}
          disabled={disabled}
          data-testid={`${testId}-var`}
          aria-label="Condition Variable"
        >
          {availableVariables.map((v) => (
            <option key={v} value={v}>
              {v}
            </option>
          ))}
          {!availableVariables.includes(condition.variable) && condition.variable && (
            <option value={condition.variable}>{condition.variable}</option>
          )}
        </select>

        {/* 2. Operator Select */}
        <select
          className="tree-input"
          value={condition.operator}
          onChange={(e) => handleOperatorChange(e.target.value as ConditionOperator)}
          disabled={disabled}
          data-testid={`${testId}-op`}
          aria-label="Condition Operator"
        >
          <option value="==">==</option>
          <option value="!=">!=</option>
          <option value="contains">contains</option>
          <option value="starts-with">starts-with</option>
          <option value="regex">regex</option>
        </select>

        {/* 3. Comparison Value Input */}
        <input
          type="text"
          className={`tree-input ${error ? 'is-invalid' : ''}`.trim()}
          placeholder="value"
          value={condition.value}
          onChange={(e) => handleValueChange(e.target.value)}
          disabled={disabled}
          data-testid={`${testId}-val`}
          aria-label="Comparison Value"
        />

        {/* 4. Row-level [NOT] Toggle */}
        <NotToggle
          active={Boolean(condition.isNot)}
          onChange={handleNotToggle}
          disabled={disabled}
          testId={`${testId}-not`}
        />

        {/* 5. Remove Button */}
        <button
          type="button"
          className="btn-tree-remove"
          onClick={onRemove}
          disabled={disabled}
          data-testid={`${testId}-remove`}
          title="Remove condition"
          aria-label="Remove condition"
        >
          &times;
        </button>
      </div>

      {error && (
        <div className="tree-cond-error" data-testid={`${testId}-error`}>
          {error}
        </div>
      )}
    </div>
  );
};
