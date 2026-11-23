import React from 'react';
import type { Action } from '../../schema/configuration';
import { ActionChip } from '../atoms/ActionChip';
import { IconButton } from '../atoms/IconButton';
import { GearWrenchIcon, TrashIcon } from '../atoms/Icons';
import { getActionTypeLabel } from './action-type-label';
import { getActionChipType, getActionColor, getActionSummary } from './action-display';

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
        <IconButton
          icon={<GearWrenchIcon />}
          label={`Edit action ${position + 1}`}
          onClick={() => onEdit(index)}
          testId={`btn-edit-action-${index}`}
        />
        <IconButton
          icon={<TrashIcon />}
          label={`Remove action ${position + 1}`}
          variant="danger"
          onClick={() => onDelete(index)}
          testId={`btn-delete-action-${index}`}
        />
      </div>
    </div>
  );
};
