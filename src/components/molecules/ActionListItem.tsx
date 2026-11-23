import React from 'react';
import type { Action } from '../../schema/configuration';
import { ActionChip, type ActionChipType } from '../atoms/ActionChip';
import { GearWrenchIcon, TrashIcon } from '../atoms/Icons';
import { getActionTypeLabel } from './action-type-label';

/**
 * One action card in the Add/Edit Configuration form.
 * Reorder controls (grip, chevrons) and drag states belong to the surrounding
 * ReorderableList row, not to this card.
 */
export interface ActionListItemProps {
  action: Action;
  /** Index in the form's `actions` array. Used in test IDs and callbacks. */
  index: number;
  /** Shown position (0-based) while a reorder is in progress. Defaults to `index`. */
  position?: number;
  isExpanded?: boolean;
  children?: React.ReactNode;
  onEdit: (index: number) => void;
  onDelete: (index: number) => void;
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
  position = index,
  isExpanded = false,
  children,
  onEdit,
  onDelete,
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
    <div className="action-list-item-card" data-testid={`action-item-${index}`}>
      <div className="action-item-left">
        <span
          className="action-index-badge"
          data-testid={`action-index-${index}`}
        >
          #{position + 1}
        </span>
        <ActionChip
          type={chipType}
          label={getActionTypeLabel(action)}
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
        {typeof action.predicate === 'string' && action.predicate.trim() !== '' && (
          <span
            className="action-conditional-marker"
            data-testid={`action-conditional-${index}`}
            title={`Runs only when: ${action.predicate}`}
          >
            ⚡ if
          </span>
        )}
      </div>

      <div className="action-item-controls">
        <button
          type="button"
          className="btn-action-tool btn-action-edit"
          data-testid={`btn-edit-action-${index}`}
          onClick={() => onEdit(index)}
          title="Edit Action"
          aria-label="Edit Action"
        >
          <GearWrenchIcon size={13} />
        </button>
        <button
          type="button"
          className="btn-action-tool btn-action-delete"
          data-testid={`btn-delete-action-${index}`}
          onClick={() => onDelete(index)}
          title="Delete Action"
          aria-label="Delete Action"
        >
          <TrashIcon size={13} />
        </button>
      </div>
    </div>
  );
};
