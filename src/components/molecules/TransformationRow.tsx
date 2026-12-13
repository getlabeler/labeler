import React from 'react';
import type { Transformation, TransformationOperation } from '../../schema/configuration';
import {
  EDITABLE_OPERATIONS,
  changeOperation,
  changeTarget,
  isEditableOperation,
  operationLabel,
} from './transformation-editing';
import { PARAMETER_FORMS } from './parameter-form-registry';
import { StepPreview } from './StepPreview';
import { IconButton } from '../atoms/IconButton';
import { TrashIcon } from '../atoms/Icons';
import type { StepTrace } from '../../engine/transforms';

export interface TransformationRowProps {
  step: Transformation;
  /** 1-based position shown as `Step #N`. */
  position: number;
  /** Variables that exist before this step, without `$`. */
  availableVariables: readonly string[];
  error?: string;
  /** The live debugger result of this step, when a preview runs. */
  preview?: StepTrace;
  /** The non-empty value this step receives on the active tab, when the Tab Context is ready. */
  currentInput?: string;
  disabled?: boolean;
  onChange: (updated: Transformation) => void;
  onDelete: () => void;
}

/**
 * One transformation step in the Stage 3 editor. Pure: props and callbacks only.
 * Each field sits on its own line because the side panel is narrow.
 */
export const TransformationRow: React.FC<TransformationRowProps> = ({
  step,
  position,
  availableVariables,
  error,
  preview,
  currentInput,
  disabled = false,
  onChange,
  onDelete,
}) => {
  const id = step.id;
  const editable = isEditableOperation(step.operation);
  const ParameterForm = PARAMETER_FORMS[step.operation];
  const sourceKnown = availableVariables.includes(step.sourceVariable);

  return (
    <div
      className={`repeater-subcard transformation-step ${error ? 'has-error' : ''}`.trim()}
      data-testid={`transformation-step-${id}`}
    >
      <div className="repeater-subcard-header">
        <span>Step #{position}</span>
        <IconButton
          icon={<TrashIcon />}
          label={`Remove step ${position}`}
          variant="danger"
          onClick={onDelete}
          disabled={disabled}
          testId={`btn-delete-transformation-${id}`}
        />
      </div>

      <div className="form-group-block">
        <label className="form-label-title" htmlFor={`transformation-operation-${id}`}>
          Operation
        </label>
        {editable ? (
          <select
            id={`transformation-operation-${id}`}
            className="form-text-input"
            value={step.operation}
            onChange={(e) => onChange(changeOperation(step, e.target.value as TransformationOperation))}
            disabled={disabled}
            data-testid={`select-transformation-operation-${id}`}
          >
            {EDITABLE_OPERATIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        ) : (
          <p className="form-help-text" data-testid={`text-transformation-operation-${id}`}>
            {operationLabel(step.operation)} — not editable here yet; it is kept unchanged on save.
          </p>
        )}
      </div>

      <div className="form-group-block">
        <label className="form-label-title" htmlFor={`transformation-source-${id}`}>
          Source variable
        </label>
        <select
          id={`transformation-source-${id}`}
          className={`form-text-input form-text-input-mono ${error && !sourceKnown ? 'is-invalid' : ''}`.trim()}
          value={step.sourceVariable}
          onChange={(e) => onChange({ ...step, sourceVariable: e.target.value } as Transformation)}
          disabled={disabled || !editable}
          data-testid={`select-transformation-source-${id}`}
        >
          {!sourceKnown && (
            <option value={step.sourceVariable}>
              {step.sourceVariable ? `$${step.sourceVariable} (not available)` : 'Select a variable'}
            </option>
          )}
          {availableVariables.map((name) => (
            <option key={name} value={name}>
              ${name}
            </option>
          ))}
        </select>
      </div>

      <div className="form-group-block">
        <label className="form-label-title" htmlFor={`transformation-target-${id}`}>
          Target variable (optional)
        </label>
        <input
          id={`transformation-target-${id}`}
          type="text"
          className="form-text-input form-text-input-mono"
          placeholder={step.sourceVariable ? `Empty: change $${step.sourceVariable} in place` : 'NEW_NAME'}
          value={step.targetVariable ?? ''}
          onChange={(e) => onChange(changeTarget(step, e.target.value))}
          disabled={disabled || !editable}
          data-testid={`input-transformation-target-${id}`}
        />
      </div>

      {editable && ParameterForm && (
        <ParameterForm
          key={`${step.id}-${step.operation}`}
          step={step}
          onChange={onChange}
          availableVariables={availableVariables}
          currentInput={currentInput}
          disabled={disabled}
        />
      )}

      {preview && <StepPreview stepId={id} trace={preview} />}

      {error && (
        <span className="form-error-msg" role="alert" data-testid={`error-transformation-${id}`}>
          {error}
        </span>
      )}
    </div>
  );
};
