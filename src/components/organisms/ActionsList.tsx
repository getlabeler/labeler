import React from 'react';
import type { Action, Configuration } from '../../schema/configuration';
import { ActionListItem } from '../molecules/ActionListItem';
import { getActionTypeLabel } from '../molecules/action-type-label';
import { PipelineStage } from '../molecules/PipelineStage';
import { ReorderableList } from './ReorderableList';
import type { ReorderState } from './reorderable-list-machine';
import type { TabContextState } from '../../engine/tab-context';

export interface ActionsListProps {
  actions: Action[];
  editingIndex?: number | null;
  editorContent?: React.ReactNode;
  onAddActionClick: () => void;
  onEditAction: (index: number) => void;
  onDeleteAction: (index: number) => void;
  /** Inserts a copy of the action at `index + 1`. Clone is hidden when this is missing. */
  onCloneAction?: (index: number) => void;
  /** Switches the action at `index` off or on (`isActive`). Disable/Enable is hidden when this is missing. */
  onToggleActionActive?: (index: number) => void;
  /**
   * Called once per drop that changes the order, with indexes into `actions`.
   * The consumer moves the action in the unsaved form; it must not write to storage.
   */
  onReorderActions: (from: number, to: number) => void;
  /** Seeds the reorder interaction state. For stories and static tests only. */
  initialReorderState?: ReorderState;
  /** Declared variables in configuration */
  declaredVariables?: ReadonlySet<string>;
  /** Tab context state and variable values */
  tabContext?: {
    state: TabContextState;
    variablesMap?: Record<string, string | undefined>;
  };
  config?: Pick<Configuration, "extractions" | "transformations" | "name">;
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
  onCloneAction,
  onToggleActionActive,
  onReorderActions,
  initialReorderState,
  declaredVariables,
  tabContext,
  config,
}) => {
  const isEditingNew = editorContent && (editingIndex === null || editingIndex === undefined);

  const handleReorder = (from: number, to: number) => {
    onReorderActions(from, to);
    focusMovedGrip(from, to);
  };

  return (
    <PipelineStage
      title="Stage 4: Actions"
      badge={`${actions.length} Configured`}
      badgeTestId="badge-actions-count"
      addLabel="Add action"
      onAdd={onAddActionClick}
      addTestId="btn-add-action"
      testId="section-actions-list"
    >

      {actions.length === 0 && !isEditingNew ? (
        <div className="actions-list-empty-box" data-testid="actions-list-empty">
          <p className="actions-list-empty-text">
            No actions configured. Click <strong>+</strong> to add a visual indicator.
          </p>
        </div>
      ) : (
        <div className="stage-items">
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
                onClone={onCloneAction}
                onToggleActive={onToggleActionActive}
                declaredVariables={declaredVariables}
                tabContext={tabContext}
                config={config}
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
    </PipelineStage>
  );
};
