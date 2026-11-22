import React from 'react';
import type { Action } from '../../schema/configuration';
import { ActionListItem } from '../molecules/ActionListItem';

export interface ActionsListProps {
  actions: Action[];
  editingIndex?: number | null;
  editorContent?: React.ReactNode;
  onAddActionClick: () => void;
  onEditAction: (index: number) => void;
  onDeleteAction: (index: number) => void;
  onMoveUpAction: (index: number) => void;
  onMoveDownAction: (index: number) => void;
}

export const ActionsList: React.FC<ActionsListProps> = ({
  actions,
  editingIndex,
  editorContent,
  onAddActionClick,
  onEditAction,
  onDeleteAction,
  onMoveUpAction,
  onMoveDownAction,
}) => {
  const isEditingNew = editorContent && (editingIndex === null || editingIndex === undefined);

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
          {actions.map((action, index) => (
            <ActionListItem
              key={index}
              action={action}
              index={index}
              isFirst={index === 0}
              isLast={index === actions.length - 1}
              isExpanded={editingIndex === index}
              onEdit={onEditAction}
              onDelete={onDeleteAction}
              onMoveUp={onMoveUpAction}
              onMoveDown={onMoveDownAction}
            >
              {editingIndex === index ? editorContent : null}
            </ActionListItem>
          ))}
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
