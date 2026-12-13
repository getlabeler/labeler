import React from 'react';
import type { Transformation } from '../../schema/configuration';
import { TransformationRow } from '../molecules/TransformationRow';
import { availableVariables, createStep, moveStep } from '../molecules/transformation-editing';
import { PipelineStage } from '../molecules/PipelineStage';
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
  /**
   * The value each step receives on the active tab, keyed by step id. Only steps
   * with a non-empty input are listed (specs/06-user-interface/tab-context/spec.md rule 11).
   */
  currentInputs?: Readonly<Record<string, string>>;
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
  currentInputs = {},
  previewControls,
  onChange,
  disabled = false,
  initialReorderState,
}) => {
  const count = steps.length;
  const replace = (index: number, updated: Transformation) =>
    onChange(steps.map((s, i) => (i === index ? updated : s)));

  return (
    <PipelineStage
      title="Stage 3: Transformations"
      badge={`${count} Configured`}
      badgeTestId="badge-transformations-count"
      addLabel="Add transformation step"
      onAdd={() => onChange([...steps, createStep(extractionVariables, steps)])}
      addTestId="btn-add-transformation"
      addDisabled={disabled}
      testId="section-transformations-summary"
    >

      {count > 0 && previewControls}

      {count === 0 ? (
        <p className="stage-desc">No transformations or lookups applied.</p>
      ) : (
        <div className="stage-items">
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
                currentInput={currentInputs[step.id]}
                disabled={disabled}
                onChange={(updated) => replace(row.index, updated)}
                onDelete={() => onChange(steps.filter((_, i) => i !== row.index))}
              />
            )}
          />
        </div>
      )}
    </PipelineStage>
  );
};
