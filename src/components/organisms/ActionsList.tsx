import React from 'react';
import type { Action } from '../../schema/configuration';
import { ActionListItem } from '../molecules/ActionListItem';
import { getActionTypeLabel } from '../molecules/action-type-label';
import { ReorderableList } from './ReorderableList';
import type { ReorderState } from './reorderable-list-machine';

export interface ActionsListProps {
  actions: Action[];
  editingIndex?: number | null;
  editorContent?: React.ReactNode;
  onAddActionClick: () => void;
  onEditAction: (index: number) => void;
  onDeleteAction: (index: number) => void;
  /**
   * Called once per drop that changes the order, with indexes into `actions`.
   * The consumer moves the action in the unsaved form; it must not write to storage.
   */
  onReorderActions: (from: number, to: number) => void;
  /** Seeds the reorder interaction state. For stories and static tests only. */
  initialReorderState?: ReorderState;
}

const actionRowLabel = (action: Action, index: number) => `Action #${index + 1} ${getActionTypeLabel(action)}`;

/**
 * Keys are array indexes, so after a drop the moved action has a new key.
 * Keep keyboard focus on the moved action's grip (Reorderable List spec §4).
 */
const focusMovedGrip = (from: number, to: number) => {
  if (typeof document === 'undefined') return;
  const active = document.activeElement;
  if (!active || active.getAttribute('data-testid') !== `action-drag-handle-${from}`) return;
  setTimeout(() => {
    const grip = document.querySelector<HTMLElement>(`[data-testid="action-drag-handle-${to}"]`);
    grip?.focus();
  }, 0);
};

/**
 * Stage 4 actions list of the Add/Edit Configuration form
 * (specs/06-user-interface/multiple-actions/spec.md).
 * The list is a Reorderable List with entity `action` and the array index as key.
 */
export const ActionsList: React.FC<ActionsListProps> = ({
  actions,
  editingIndex,
  editorContent,
  onAddActionClick,
  onEditAction,
  onDeleteAction,
  onReorderActions,
  initialReorderState,
}) => {
  const isEditingNew = editorContent && (editingIndex === null || editingIndex === undefined);

  const handleReorder = (from: number, to: number) => {
    onReorderActions(from, to);
    focusMovedGrip(from, to);
  };

  return (
    <div
      className="pipeline-spec-box stage-actions-list-box"
      data-testid="section-actions-list"
    >
      <div className="pipeline-spec-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span className="stage-title">Stage 4: Actions</span>
          <span className="stage-badge badge-blue">
            {actions.length} {actions.length === 1 ? 'Action' : 'Actions'}
          </span>
        </div>
        <button
          type="button"
          className="btn-primary-orange btn-add-action-pill"
          data-testid="btn-add-action"
          onClick={onAddActionClick}
        >
          + Add Action
        </button>
      </div>

      {actions.length === 0 && !isEditingNew ? (
        <div className="actions-list-empty-box" data-testid="actions-list-empty">
          <p className="actions-list-empty-text">
            No actions configured. Click <strong>+ Add Action</strong> to define visual indicators.
          </p>
        </div>
      ) : (
        <div className="action-items-list">
          <ReorderableList<Action>
            items={actions}
            entity="action"
            getKey={(_, index) => String(index)}
            getLabel={actionRowLabel}
            ariaLabel="Actions"
            onReorder={handleReorder}
            initialState={initialReorderState}
            renderRow={(action, row) => (
              <ActionListItem
                action={action}
                index={row.index}
                position={row.position}
                isExpanded={editingIndex === row.index}
                onEdit={onEditAction}
                onDelete={onDeleteAction}
              >
                {editingIndex === row.index ? editorContent : null}
              </ActionListItem>
            )}
          />
          {isEditingNew && (
            <div
              className="action-list-item-card action-item-expanded action-item-new"
              data-testid="action-item-new"
            >
              {editorContent}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
