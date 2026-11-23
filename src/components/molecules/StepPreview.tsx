import React from 'react';
import type { StepTrace } from '../../engine/transforms';

export interface StepPreviewProps {
  stepId: string;
  trace: StepTrace;
}

/**
 * The live debugger result of one step (specs/03-transform/spec.md §1.7,
 * fallbacks/spec.md §1.4). Pure: props only. Three states: a defined value in quotes,
 * an empty string pill, or a cleared value with the reason.
 */
export const StepPreview: React.FC<StepPreviewProps> = ({ stepId, trace }) => {
  const state = trace.skipped ? 'skipped' : trace.value === undefined ? 'cleared' : trace.value === '' ? 'empty' : 'defined';
  return (
    <div
      className={`step-preview step-preview-${state}`}
      data-testid={`transformation-preview-${stepId}`}
      data-state={state}
      aria-live="polite"
    >
      <span className="step-preview-target">${trace.target} =</span>{' '}
      {state === 'defined' && (
        <>
          <span className="step-preview-badge">✓ Defined</span>{' '}
          <code className="step-preview-value" data-testid={`preview-value-${stepId}`}>
            &quot;{trace.value}&quot;
          </code>
        </>
      )}
      {state === 'empty' && (
        <>
          <span className="step-preview-badge">✓ Empty String</span>{' '}
          <span className="step-preview-pill" data-testid={`pill-empty-string-${stepId}`}>
            [Empty String]
          </span>
        </>
      )}
      {state === 'cleared' && (
        <>
          <span className="step-preview-badge">⚠️ Cleared (undefined)</span>{' '}
          <span className="step-preview-reason" data-testid={`preview-reason-${stepId}`}>
            {trace.reason ?? 'Value is missing'}
          </span>
        </>
      )}
      {state === 'skipped' && (
        <>
          <span className="step-preview-badge">⏭ Skipped</span>{' '}
          <span className="step-preview-reason" data-testid={`preview-reason-${stepId}`}>
            {trace.reason ?? 'The step did not run'}
          </span>
        </>
      )}
    </div>
  );
};
