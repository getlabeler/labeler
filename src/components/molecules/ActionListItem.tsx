import React from 'react';
import type { Action, Configuration } from '../../schema/configuration';
import { isEnabled } from '../../schema/values';
import { ActionThumbnail } from '../atoms/ActionThumbnail';
import { EditIcon, TrashIcon } from '../atoms/Icons';
import { EllipsisMenu } from '../EllipsisMenu';
import { getActionTypeLabel } from './action-type-label';
import { displayColor } from '../color';
import { getActionColor, getActionSummary, getActionThumbnail } from './action-display';
import {
  computeActionOutcome,
  parsePredicate,
  recognizeVisualModel,
  validatePredicate,
  type VisualModel,
  type VisualRow,
} from '../../engine/predicates';
import type { TabContextState } from '../../engine/tab-context';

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
  /** Declared variables for checking predicate validity */
  declaredVariables?: ReadonlySet<string>;
  /** Tab context state and variable values */
  tabContext?: {
    state: TabContextState;
    variablesMap?: Record<string, string | undefined>;
  };
  config?: Pick<Configuration, "extractions" | "transformations" | "name">;
}

function renderVisualRow(row: VisualRow, key: number): React.ReactNode {
  const v = <span className="action-predicate-var">{row.variable}</span>;
  switch (row.test) {
    case 'is':
      return <span key={key}>{v} is "{row.value ?? ''}"</span>;
    case 'is not':
      return <span key={key}>{v} is not "{row.value ?? ''}"</span>;
    case 'contains':
      return <span key={key}>{v} contains "{row.value ?? ''}"</span>;
    case 'does not contain':
      return <span key={key}>{v} does not contain "{row.value ?? ''}"</span>;
    case 'is one of': {
      const items = (row.values ?? []).map((x) => `"${x}"`).join(', ');
      return <span key={key}>{v} is one of {items}</span>;
    }
    case 'is not one of': {
      const items = (row.values ?? []).map((x) => `"${x}"`).join(', ');
      return <span key={key}>{v} is not one of {items}</span>;
    }
    case 'has a value':
      return <span key={key}>{v} has a value</span>;
    case 'is empty':
      return <span key={key}>{v} is empty</span>;
    case 'is missing':
      return <span key={key}>{v} is missing</span>;
    case 'is present':
      return <span key={key}>{v} is present</span>;
  }
}

function renderVisualSentence(model: VisualModel): React.ReactNode {
  if (model.rows.length === 0) return '';
  if (model.rows.length === 1) return renderVisualRow(model.rows[0], 0);

  if (model.join === 'xor' && model.rows.length === 2) {
    return (
      <>
        {renderVisualRow(model.rows[0], 0)}, or {renderVisualRow(model.rows[1], 1)}, but not both
      </>
    );
  }

  const joinWord = model.join === 'or' ? ' or ' : ' and ';
  return model.rows.map((row, idx) => (
    <React.Fragment key={idx}>
      {idx > 0 && joinWord}
      {renderVisualRow(row, idx)}
    </React.Fragment>
  ));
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
  declaredVariables,
  tabContext,
  config,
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

  const rawPredicate = action.predicate;
  const predicate = typeof rawPredicate === 'string' ? rawPredicate.trim() : '';
  const enabled = isEnabled(action);
  const n = position + 1;

  // Validate predicate if present
  const problem = predicate && declaredVariables
    ? validatePredicate(rawPredicate as string, declaredVariables)
    : null;

  // Format condition line sentence if recognized as visual rows, otherwise raw formula
  let conditionDisplay: React.ReactNode = predicate;
  let isFormula = true;
  if (predicate) {
    const parsed = parsePredicate(rawPredicate as string);
    if (parsed.ok) {
      const visualModel = recognizeVisualModel(parsed.ast);
      if (visualModel) {
        conditionDisplay = renderVisualSentence(visualModel);
        isFormula = false;
      }
    }
  }

  // Compute status tag if action is enabled and tab context is ready
  let statusTag: React.ReactNode = null;
  if (enabled && tabContext && tabContext.state === 'ready') {
    const outcomeResult = computeActionOutcome(
      action,
      config ?? { extractions: [], transformations: [], name: 'Action' },
      tabContext.variablesMap ?? {}
    );

    if (outcomeResult.outcome === 'shown') {
      statusTag = (
        <span
          className="action-status-tag"
          data-testid={`action-status-${index}`}
          data-state="shows"
          title="Shows here"
        >
          Shows here
        </span>
      );
    } else if (outcomeResult.outcome === 'skipped-condition') {
      statusTag = (
        <span
          className="action-status-tag"
          data-testid={`action-status-${index}`}
          data-state="hidden"
          title={outcomeResult.explanation?.decidingClause.formatted}
        >
          Hidden here
        </span>
      );
    } else if (outcomeResult.outcome === 'skipped-invalid') {
      statusTag = (
        <span
          className="action-status-tag status-danger"
          data-testid={`action-status-${index}`}
          data-state="invalid"
          title={outcomeResult.problem?.message}
        >
          Never shows
        </span>
      );
    }
  }

  return (
    <div
      className={`action-list-item-card action-card-thumb${enabled ? '' : ' is-disabled'}${problem ? ' has-condition-error' : ''}`}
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
        {!enabled && (
          <span className="action-disabled-tag" data-testid={`action-disabled-${index}`}>
            Disabled
          </span>
        )}
        {statusTag}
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
                      label: enabled ? 'Disable' : 'Enable',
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
          <span className="action-predicate-kw">Only when</span>{" "}
          <span className={`action-predicate-expr${isFormula ? ' is-formula' : ''}`} title={predicate}>
            {conditionDisplay}
          </span>
        </div>
      )}
      {problem && (
        <div className="action-condition-error" data-testid={`action-condition-error-${index}`}>
          {problem.message}
        </div>
      )}
    </div>
  );
};
