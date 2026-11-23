import React from 'react';
import type { Action } from '../../schema/configuration';
import { ActionThumbnail } from '../atoms/ActionThumbnail';
import { EditIcon, TrashIcon } from '../atoms/Icons';
import { EllipsisMenu } from '../EllipsisMenu';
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
  /** Inserts a copy of the action directly after it. The menu hides Clone when this is missing. */
  onClone?: (index: number) => void;
  /** Switches the action off or on. The menu hides Disable/Enable when this is missing. */
  onToggleActive?: (index: number) => void;
  onDelete: (index: number) => void;
}

export const ActionListItem: React.FC<ActionListItemProps> = ({
  action,
  index,
  position = index,
  isExpanded = false,
  children,
  onEdit,
  onClone,
  onToggleActive,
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
  const isActive = action.isActive !== false;
  const n = position + 1;

  return (
    <div
      className={`action-list-item-card action-card-thumb${isActive ? '' : ' is-disabled'}`}
      data-testid={`action-item-${index}`}
    >
      {/* Line 1: what the indicator looks like, its type and color, and the controls. */}
      <div className="action-card-head">
        <ActionThumbnail {...getActionThumbnail(action)} testId={`action-thumbnail-${index}`} />
        <div className="action-card-type">
          <span data-testid={`action-type-badge-${index}`}>{getActionTypeLabel(action)}</span>
          <span className="action-card-color" data-testid={`action-swatch-${index}`} title={`Color: ${color}`}>
            {displayColor(color)}
          </span>
        </div>
        {!isActive && (
          <span className="action-disabled-tag" data-testid={`action-disabled-${index}`}>
            Disabled
          </span>
        )}
        <div className="action-item-controls">
          <EllipsisMenu
            testId={`btn-action-menu-${index}`}
            ariaLabel={`Action ${n} menu`}
            trigger={<EditIcon size={14} />}
            openOnHover
            options={[
              {
                label: 'Edit',
                icon: <EditIcon size={14} />,
                onClick: () => onEdit(index),
                testId: `btn-edit-action-${index}`,
              },
              ...(onClone
                ? [{ label: 'Clone', onClick: () => onClone(index), testId: `btn-clone-action-${index}` }]
                : []),
              ...(onToggleActive
                ? [
                    {
                      label: isActive ? 'Disable' : 'Enable',
                      onClick: () => onToggleActive(index),
                      testId: `btn-toggle-action-${index}`,
                    },
                  ]
                : []),
              {
                label: 'Delete',
                icon: <TrashIcon size={14} />,
                onClick: () => onDelete(index),
                variant: 'danger' as const,
                testId: `btn-delete-action-${index}`,
              },
            ]}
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
