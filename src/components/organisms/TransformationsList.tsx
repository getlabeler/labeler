import React from 'react';
import type { Transformation } from '../../schema/configuration';
import { TransformationRow } from '../molecules/TransformationRow';
import { availableVariables, createStep, moveStep } from '../molecules/transformation-editing';
import { ReorderableList } from './ReorderableList';
import type { ReorderState } from './reorderable-list-machine';
import type { StepTrace } from '../../engine/transforms';

export interface TransformationsListProps {
  steps: readonly Transformation[];
  /** Extraction target names (bare), in extraction order. */
  extractionVariables: readonly string[];
  /** One error message per invalid step, keyed by step id. */
  errors?: Readonly<Record<string, string>>;
  /** Live debugger result per step id. */
  previews?: Readonly<Record<string, StepTrace>>;
  /** The debugger controls, shown above the steps. */
  previewControls?: React.ReactNode;
  /** Called with the full new list after every add, edit, delete or reorder. */
  onChange: (steps: Transformation[]) => void;
  disabled?: boolean;
  /** Seeds the reorder interaction state. For stories and static tests only. */
  initialReorderState?: ReorderState;
}

const stepLabel = (step: Transformation, index: number) =>
  `Step #${index + 1} ${step.operation} $${step.sourceVariable || '?'}`;

/**
 * Stage 3 of the Add/Edit Configuration form (specs/06-user-interface/spec.md).
 * A Reorderable List with entity `transformation` and the step id as key.
 * Pure: it changes nothing itself and reports every new list through onChange.
 */
export const TransformationsList: React.FC<TransformationsListProps> = ({
  steps,
  extractionVariables,
  errors = {},
  previews = {},
  previewControls,
  onChange,
  disabled = false,
  initialReorderState,
}) => {
  const count = steps.length;
  const replace = (index: number, updated: Transformation) =>
    onChange(steps.map((s, i) => (i === index ? updated : s)));

  return (
    <div className="pipeline-spec-box" data-testid="section-transformations-summary">
      <div
        className="pipeline-spec-header"
        style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
      >
        <div>
          <span className="stage-title">Stage 3: Transformations</span>
          <span
            className="stage-badge badge-neutral"
            style={{ marginLeft: '8px' }}
            data-testid="badge-transformations-count"
          >
            {count} Configured
          </span>
        </div>
        <button
          type="button"
          className="btn-tool"
          style={{ fontSize: '11px', padding: '2px 8px' }}
          onClick={() => onChange([...steps, createStep(extractionVariables, steps)])}
          disabled={disabled}
          data-testid="btn-add-transformation"
        >
          + Add Step
        </button>
      </div>

      {count > 0 && previewControls}

      {count === 0 ? (
        <p className="stage-desc" style={{ marginTop: '6px' }}>
          No transformations or lookups applied.
        </p>
      ) : (
        <div className="transformations-list-container" style={{ marginTop: '10px' }}>
          <ReorderableList<Transformation>
            items={steps}
            entity="transformation"
            getKey={(step) => step.id}
            getLabel={stepLabel}
            ariaLabel="Transformation steps"
            disabled={disabled}
            onReorder={(from, to) => onChange(moveStep(steps, from, to))}
            initialState={initialReorderState}
            renderRow={(step, row) => (
              <TransformationRow
                step={step}
                position={row.position + 1}
                availableVariables={availableVariables(extractionVariables, steps, row.index)}
                error={errors[step.id]}
                preview={previews[step.id]}
                disabled={disabled}
                onChange={(updated) => replace(row.index, updated)}
                onDelete={() => onChange(steps.filter((_, i) => i !== row.index))}
              />
            )}
          />
        </div>
      )}
    </div>
  );
};
