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
  onReorderActions?: (sourceIndex: number, targetIndex: number) => void;
}

let activeDragIndex: number | null = null;

export const ActionsList: React.FC<ActionsListProps> = ({
  actions,
  editingIndex,
  editorContent,
  onAddActionClick,
  onEditAction,
  onDeleteAction,
  onMoveUpAction,
  onMoveDownAction,
  onReorderActions,
}) => {
  const isEditingNew = editorContent && (editingIndex === null || editingIndex === undefined);

  const handleDragStart = (e: React.DragEvent<HTMLDivElement>, index: number) => {
    activeDragIndex = index;
    try {
      e.dataTransfer?.setData?.('text/plain', String(index));
      if (e.dataTransfer) {
        e.dataTransfer.effectAllowed = 'move';
      }
    } catch {
      // Ignore if dataTransfer is restricted
    }
    (e.currentTarget as HTMLElement)?.classList?.add('is-dragging');
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault?.();
    try {
      if (e.dataTransfer) {
        e.dataTransfer.dropEffect = 'move';
      }
    } catch {
      // Ignore
    }
    (e.currentTarget as HTMLElement)?.classList?.add('is-drag-over');
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    (e.currentTarget as HTMLElement)?.classList?.remove('is-drag-over');
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>, targetIndex: number) => {
    e.preventDefault?.();
    (e.currentTarget as HTMLElement)?.classList?.remove('is-drag-over');
    let sourceIndex = NaN;
    try {
      const sourceStr = e.dataTransfer?.getData?.('text/plain');
      if (sourceStr !== '' && sourceStr !== undefined && sourceStr !== null) {
        sourceIndex = parseInt(sourceStr, 10);
      }
    } catch {
      // Fallback
    }

    if (isNaN(sourceIndex) && activeDragIndex !== null) {
      sourceIndex = activeDragIndex;
    }
    activeDragIndex = null;

    if (
      !isNaN(sourceIndex) &&
      sourceIndex !== targetIndex
    ) {
      onReorderActions?.(sourceIndex, targetIndex);
    }
  };

  const handleDragEnd = (e: React.DragEvent<HTMLDivElement>) => {
    activeDragIndex = null;
    (e.currentTarget as HTMLElement)?.classList?.remove('is-dragging');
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
              onDragStart={handleDragStart}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onDragEnd={handleDragEnd}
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
