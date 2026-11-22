import React from 'react';
import type { Action } from '../../schema/configuration';
import { ActionChip, type ActionChipType } from '../atoms/ActionChip';

export interface ActionListItemProps {
  action: Action;
  index: number;
  isFirst: boolean;
  isLast: boolean;
  isExpanded?: boolean;
  children?: React.ReactNode;
  onEdit: (index: number) => void;
  onDelete: (index: number) => void;
  onMoveUp: (index: number) => void;
  onMoveDown: (index: number) => void;
}

export function getActionChipType(actionType: string): ActionChipType {
  if (actionType === 'page_border' || actionType === 'border') return 'border';
  if (actionType === 'banner') return 'banner';
  if (actionType === 'tab' || actionType === 'tab_title') return 'tab-title';
  return 'ribbon';
}

export function getActionColor(action: Action): string {
  if (action.color) return action.color;
  if (action.type === 'banner') return '#dc2626';
  if (action.type === 'tab' || action.type === 'tab_title') return '#06b6d4';
  if (action.type === 'corner_badge' || action.type === 'badge') return '#b71c1c';
  return '#ff0000';
}

export function getActionSummary(action: Action): string {
  if (action.type === 'page_border' || action.type === 'border') {
    const width = action.width || '4px';
    const style = action.style || 'solid';
    const parts = [`${width} ${style}`];
    if (action.pulse) {
      parts.push(`pulse: ${action.pulseDuration || 3}s`);
    }
    if (action.flash) {
      parts.push('flash');
    }
    return parts.join(', ');
  }
  if (action.type === 'banner') {
    const pos = action.position === 'bottom' ? 'Bottom banner' : 'Top banner';
    const text = action.content || action.text || '';
    return `${pos}: '${text}'`;
  }
  if (action.type === 'tab' || action.type === 'tab_title') {
    const mode = action.mode || 'replace';
    const modeLabel = mode.charAt(0).toUpperCase() + mode.slice(1);
    const text = action.text || action.content || '';
    return `${modeLabel}: '${text}'`;
  }
  if (action.type === 'corner_badge' || action.type === 'badge') {
    const corner = action.corner || action.position || 'top-right';
    const text = action.text || action.content || '';
    return `Corner badge (${corner}): '${text}'`;
  }
  return action.text || action.content || action.type;
}

export const ActionListItem: React.FC<ActionListItemProps> = ({
  action,
  index,
  isFirst,
  isLast,
  isExpanded = false,
  children,
  onEdit,
  onDelete,
  onMoveUp,
  onMoveDown,
}) => {
  const chipType = getActionChipType(action.type);
  const color = getActionColor(action);
  const summary = getActionSummary(action);

  if (isExpanded) {
    return (
      <div
        className="action-list-item-card action-item-expanded"
        data-testid={`action-item-${index}`}
      >
        {children}
      </div>
    );
  }

  return (
    <div
      className="action-list-item-card"
      data-testid={`action-item-${index}`}
    >
      <div className="action-item-left">
        <span
          className="action-index-badge"
          data-testid={`action-index-${index}`}
        >
          #{index + 1}
        </span>
        <ActionChip
          type={chipType}
          label={action.type}
          testId={`action-type-badge-${index}`}
        />
        <span
          className="action-color-swatch"
          data-testid={`action-swatch-${index}`}
          style={{ backgroundColor: color }}
          title={`Color: ${color}`}
        />
        <span
          className="action-summary-text"
          data-testid={`action-summary-${index}`}
          title={summary}
        >
          {summary}
        </span>
      </div>

      <div className="action-item-controls">
        <button
          type="button"
          className="btn-action-tool btn-action-move"
          data-testid={`btn-move-up-action-${index}`}
          disabled={isFirst}
          onClick={() => onMoveUp(index)}
          title="Move Up"
          aria-label="Move Up"
        >
          ▲
        </button>
        <button
          type="button"
          className="btn-action-tool btn-action-move"
          data-testid={`btn-move-down-action-${index}`}
          disabled={isLast}
          onClick={() => onMoveDown(index)}
          title="Move Down"
          aria-label="Move Down"
        >
          ▼
        </button>
        <button
          type="button"
          className="btn-action-tool btn-action-edit"
          data-testid={`btn-edit-action-${index}`}
          onClick={() => onEdit(index)}
          title="Edit Action"
        >
          Edit
        </button>
        <button
          type="button"
          className="btn-action-tool btn-action-delete"
          data-testid={`btn-delete-action-${index}`}
          onClick={() => onDelete(index)}
          title="Delete Action"
        >
          Delete
        </button>
      </div>
    </div>
  );
};
