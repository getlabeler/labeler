import React from 'react';
import type { Action } from '../../schema/configuration';
import { ActionThumbnail } from '../atoms/ActionThumbnail';
import { IconButton } from '../atoms/IconButton';
import { GearWrenchIcon, TrashIcon } from '../atoms/Icons';
import { getActionTypeLabel } from './action-type-label';
import { displayColor } from '../color';
import { getActionColor, getActionSummary, getActionThumbnail } from './action-display';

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

  const predicate = typeof action.predicate === 'string' ? action.predicate.trim() : '';

  return (
    <div className="action-list-item-card action-card-thumb" data-testid={`action-item-${index}`}>
      {/* Line 1: what the indicator looks like, its type and color, and the controls. */}
      <div className="action-card-head">
        <ActionThumbnail {...getActionThumbnail(action)} testId={`action-thumbnail-${index}`} />
        <div className="action-card-type">
          <span data-testid={`action-type-badge-${index}`}>{getActionTypeLabel(action)}</span>
          <span className="action-card-color" data-testid={`action-swatch-${index}`} title={`Color: ${color}`}>
            {displayColor(color)}
          </span>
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

      {/* The summary and predicate get the full card width. */}
      <span className="action-summary-text" data-testid={`action-summary-${index}`} title={summary}>
        {summary}
      </span>
      {predicate && (
        <div className="action-predicate-line" data-testid={`action-conditional-${index}`}>
          <span className="action-predicate-kw">⚡ if</span>
          <span className="action-predicate-expr" title={`Runs only when: ${predicate}`}>
            {predicate}
          </span>
        </div>
      )}
    </div>
  );
};
