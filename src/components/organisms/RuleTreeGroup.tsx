import React from 'react';
import { OperatorSelect } from '../atoms/OperatorSelect';
import type { LogicalOperator } from '../atoms/OperatorSelect';
import { NotToggle } from '../atoms/NotToggle';
import { RuleTreeConditionRow } from '../molecules/RuleTreeConditionRow';
import type { ConditionData } from '../molecules/RuleTreeConditionRow';

export interface RuleTreeGroupData {
  id?: string;
  operator: LogicalOperator;
  isNot?: boolean;
  conditions: ConditionData[];
  children?: RuleTreeGroupData[];
  evaluationResult?: boolean | null;
}

export interface RuleTreeGroupProps {
  depth?: number;
  maxDepth?: number;
  group: RuleTreeGroupData;
  availableVariables?: string[];
  onChange: (updatedGroup: RuleTreeGroupData) => void;
  onRemoveGroup?: () => void;
  onAddCondition?: () => void;
  onAddChildGroup?: () => void;
  conditionErrors?: Record<number, string>;
  disabled?: boolean;
  className?: string;
  testId?: string;
}

const depthTitles: Record<number, string> = {
  0: '( Root Group )',
  1: '( Nested Group )',
  2: '( Nested Sub-Group )',
};

export const RuleTreeGroup: React.FC<RuleTreeGroupProps> = ({
  depth = 0,
  maxDepth = 2,
  group,
  availableVariables = ['$ROLE', '$ENV', '$DEBUG_MODE', '$CLUSTER', '$TENANT'],
  onChange,
  onRemoveGroup,
  onAddCondition,
  onAddChildGroup,
  conditionErrors = {},
  disabled = false,
  className = '',
  testId = 'tree-group',
}) => {
  const currentDepth = Math.min(depth, maxDepth);
  const depthClass = `tree-depth-${currentDepth}`;
  const title = depthTitles[currentDepth] || `( Depth ${currentDepth} Group )`;
  const isMaxDepth = currentDepth >= maxDepth;

  // Handle operator change
  const handleOperatorChange = (newOp: LogicalOperator) => {
    onChange({
      ...group,
      operator: newOp,
    });
  };

  // Handle group NOT toggle
  const handleGroupNotToggle = (isNot: boolean) => {
    onChange({
      ...group,
      isNot,
    });
  };

  // Condition handlers
  const handleConditionChange = (idx: number, updated: ConditionData) => {
    const nextConditions = [...group.conditions];
    nextConditions[idx] = updated;
    onChange({
      ...group,
      conditions: nextConditions,
    });
  };

  const handleConditionRemove = (idx: number) => {
    onChange({
      ...group,
      conditions: group.conditions.filter((_, i) => i !== idx),
    });
  };

  const handleDefaultAddCondition = () => {
    if (onAddCondition) {
      onAddCondition();
      return;
    }
    const defaultVar = availableVariables[0] || '$ROLE';
    const newCond: ConditionData = {
      id: `cond-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      variable: defaultVar,
      operator: '==',
      value: '',
      isNot: false,
    };
    onChange({
      ...group,
      conditions: [...group.conditions, newCond],
    });
  };

  // Child group handlers
  const handleChildGroupChange = (childIdx: number, updatedChild: RuleTreeGroupData) => {
    const nextChildren = [...(group.children || [])];
    nextChildren[childIdx] = updatedChild;
    onChange({
      ...group,
      children: nextChildren,
    });
  };

  const handleChildGroupRemove = (childIdx: number) => {
    const nextChildren = (group.children || []).filter((_, i) => i !== childIdx);
    onChange({
      ...group,
      children: nextChildren,
    });
  };

  const handleDefaultAddChildGroup = () => {
    if (isMaxDepth || disabled) return;
    if (onAddChildGroup) {
      onAddChildGroup();
      return;
    }
    const defaultVar = availableVariables[0] || '$ENV';
    const newGroup: RuleTreeGroupData = {
      id: `group-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      operator: currentDepth === 0 ? 'OR' : 'AND',
      isNot: false,
      conditions: [
        {
          id: `cond-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
          variable: defaultVar,
          operator: '==',
          value: '',
          isNot: false,
        },
      ],
      children: [],
    };
    onChange({
      ...group,
      children: [...(group.children || []), newGroup],
    });
  };

  return (
    <div
      className={`tree-group-box ${depthClass} ${className}`.trim()}
      data-testid={`${testId}-depth-${currentDepth}`}
      data-depth={currentDepth}
    >
      {/* Header */}
      <div className="tree-group-header">
        <div className="tree-op-selector-wrap">
          <span className={`tree-group-title tree-group-title--${currentDepth}`}>
            {title}
          </span>
          <OperatorSelect
            value={group.operator}
            onChange={handleOperatorChange}
            disabled={disabled}
            testId={`${testId}-op-${currentDepth}`}
          />
          {group.evaluationResult !== undefined && group.evaluationResult !== null && (
            <span
              className={`ast-eval-badge ${group.evaluationResult ? 'is-true' : 'is-false'}`}
              data-testid={`${testId}-eval-badge-${currentDepth}`}
            >
              {group.evaluationResult ? '✅ TRUE' : '⛔ FALSE'}
            </span>
          )}
        </div>

        <div className="tree-group-controls">
          <NotToggle
            active={Boolean(group.isNot)}
            onChange={handleGroupNotToggle}
            disabled={disabled}
            testId={`${testId}-group-not-${currentDepth}`}
            title="Invert entire group (NOT)"
          />
          {currentDepth > 0 && onRemoveGroup && (
            <button
              type="button"
              className="btn-tree-remove"
              onClick={onRemoveGroup}
              disabled={disabled}
              data-testid={`${testId}-remove-group-${currentDepth}`}
              title="Remove group"
              aria-label="Remove group"
            >
              &times;
            </button>
          )}
        </div>
      </div>

      {/* Conditions List */}
      <div className="tree-conditions-list">
        {group.conditions.map((cond, idx) => (
          <RuleTreeConditionRow
            key={cond.id || `cond-${currentDepth}-${idx}`}
            condition={cond}
            availableVariables={availableVariables}
            onChange={(updated) => handleConditionChange(idx, updated)}
            onRemove={() => handleConditionRemove(idx)}
            error={conditionErrors[idx]}
            disabled={disabled}
            testId={`${testId}-cond-${currentDepth}-${idx}`}
          />
        ))}
      </div>

      {/* Child Groups (Recursive) */}
      {group.children && group.children.length > 0 && (
        <div className="tree-child-groups">
          {group.children.map((child, childIdx) => (
            <RuleTreeGroup
              key={child.id || `child-${currentDepth + 1}-${childIdx}`}
              depth={currentDepth + 1}
              maxDepth={maxDepth}
              group={child}
              availableVariables={availableVariables}
              onChange={(updated) => handleChildGroupChange(childIdx, updated)}
              onRemoveGroup={() => handleChildGroupRemove(childIdx)}
              disabled={disabled}
              testId={`${testId}-child-${childIdx}`}
            />
          ))}
        </div>
      )}

      {/* Action Buttons Row */}
      <div className="tree-action-btns-row">
        <button
          type="button"
          className="btn-tree-add"
          onClick={handleDefaultAddCondition}
          disabled={disabled}
          data-testid={`${testId}-add-condition-${currentDepth}`}
        >
          + Add Condition
        </button>

        <button
          type="button"
          className={`btn-tree-add btn-tree-add--subgroup ${isMaxDepth ? 'disabled' : ''}`}
          onClick={handleDefaultAddChildGroup}
          disabled={disabled || isMaxDepth}
          data-testid={`${testId}-add-group-${currentDepth}`}
          title={isMaxDepth ? 'Max nesting depth reached (depth 2)' : '+ Add ( ) Sub-Group'}
        >
          + Add ( ) Sub-Group
        </button>
      </div>
    </div>
  );
};
