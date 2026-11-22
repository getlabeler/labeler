import React from 'react';
import type { Action } from '../../schema/configuration';
import { ActionListItem } from '../molecules/ActionListItem';

export interface ActionsListProps {
  actions: Action[];
  onAddActionClick: () => void;
  onEditAction: (index: number) => void;
  onDeleteAction: (index: number) => void;
  onMoveUpAction: (index: number) => void;
  onMoveDownAction: (index: number) => void;
}

export const ActionsList: React.FC<ActionsListProps> = ({
  actions,
  onAddActionClick,
  onEditAction,
  onDeleteAction,
  onMoveUpAction,
  onMoveDownAction,
}) => {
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

      {actions.length === 0 ? (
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
              onEdit={onEditAction}
              onDelete={onDeleteAction}
              onMoveUp={onMoveUpAction}
              onMoveDown={onMoveDownAction}
            />
          ))}
        </div>
      )}
    </div>
  );
};
