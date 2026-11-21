import React from 'react';

export type TransformationOp = 'to-upper' | 'to-lower' | 'trim' | 'split-take' | 'custom-js';

export interface TransformationData {
  id?: string;
  sourceVariable: string;
  targetVariable?: string;
  operation: TransformationOp;
  splitDelimiter?: string;
  splitSide?: 'left' | 'right';
  splitTake?: number;
  customJs?: string;
}

export interface TransformationRowProps {
  index: number;
  data: TransformationData;
  availableVariables?: string[];
  onChange: (updated: TransformationData) => void;
  onRemove: () => void;
  error?: string;
  disabled?: boolean;
  className?: string;
  testId?: string;
}

export const TransformationRow: React.FC<TransformationRowProps> = ({
  index,
  data,
  availableVariables = [],
  onChange,
  onRemove,
  error,
  disabled = false,
  className = '',
  testId = 'transformation-row',
}) => {
  const handleFieldChange = <K extends keyof TransformationData>(key: K, val: TransformationData[K]) => {
    onChange({
      ...data,
      [key]: val,
    });
  };

  return (
    <div
      className={`repeater-subcard ${error ? 'has-error' : ''} ${className}`.trim()}
      data-testid={`${testId}-${index}`}
    >
      <div className="repeater-subcard-header">
        <span>Transformation #{index + 1}</span>
        <button
          type="button"
          className="btn-remove-subitem"
          onClick={onRemove}
          disabled={disabled}
          data-testid={`${testId}-remove-${index}`}
          aria-label={`Remove transformation ${index + 1}`}
        >
          Remove
        </button>
      </div>

      <div className="grid-2">
        <div className="form-group-block">
          <label className="form-label-title" htmlFor={`trans-source-${index}`}>
            Input Variable
          </label>
          {availableVariables.length > 0 ? (
            <select
              id={`trans-source-${index}`}
              className={`form-text-input form-text-input-mono ${error ? 'is-invalid' : ''}`.trim()}
              value={data.sourceVariable}
              onChange={(e) => handleFieldChange('sourceVariable', e.target.value)}
              disabled={disabled}
              data-testid={`${testId}-sourceVariable-${index}`}
            >
              {availableVariables.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          ) : (
            <input
              id={`trans-source-${index}`}
              type="text"
              className={`form-text-input form-text-input-mono ${error ? 'is-invalid' : ''}`.trim()}
              placeholder="$VAR"
              value={data.sourceVariable}
              onChange={(e) => handleFieldChange('sourceVariable', e.target.value)}
              disabled={disabled}
              data-testid={`${testId}-sourceVariable-${index}`}
            />
          )}
          {error && (
            <span className="form-error-msg" data-testid={`${testId}-error-${index}`}>
              {error}
            </span>
          )}
        </div>

        <div className="form-group-block">
          <label className="form-label-title" htmlFor={`trans-target-${index}`}>
            Output Variable
          </label>
          <input
            id={`trans-target-${index}`}
            type="text"
            className="form-text-input form-text-input-mono"
            placeholder="Leave blank to overwrite"
            value={data.targetVariable || ''}
            onChange={(e) => handleFieldChange('targetVariable', e.target.value)}
            disabled={disabled}
            data-testid={`${testId}-targetVariable-${index}`}
          />
        </div>
      </div>

      <div className="form-group-block">
        <label className="form-label-title" htmlFor={`trans-op-${index}`}>
          Operation
        </label>
        <select
          id={`trans-op-${index}`}
          className="form-text-input"
          value={data.operation}
          onChange={(e) => handleFieldChange('operation', e.target.value as TransformationOp)}
          disabled={disabled}
          data-testid={`${testId}-operation-${index}`}
        >
          <option value="to-upper">to-upper (Uppercase)</option>
          <option value="to-lower">to-lower (Lowercase)</option>
          <option value="trim">trim (Trim whitespace)</option>
          <option value="split-take">split-take (Split & take segment)</option>
          <option value="custom-js">custom-js (User provided JS)</option>
        </select>
      </div>

      {data.operation === 'split-take' && (
        <div className="grid-3">
          <div className="form-group-block">
            <label className="form-label-title" htmlFor={`trans-delim-${index}`}>
              Delimiter
            </label>
            <input
              id={`trans-delim-${index}`}
              type="text"
              className="form-text-input form-text-input-mono"
              value={data.splitDelimiter !== undefined ? data.splitDelimiter : '-'}
              onChange={(e) => handleFieldChange('splitDelimiter', e.target.value)}
              disabled={disabled}
              data-testid={`${testId}-splitDelimiter-${index}`}
            />
          </div>
          <div className="form-group-block">
            <label className="form-label-title" htmlFor={`trans-side-${index}`}>
              Side
            </label>
            <select
              id={`trans-side-${index}`}
              className="form-text-input"
              value={data.splitSide || 'left'}
              onChange={(e) => handleFieldChange('splitSide', e.target.value as 'left' | 'right')}
              disabled={disabled}
              data-testid={`${testId}-splitSide-${index}`}
            >
              <option value="left">Left</option>
              <option value="right">Right</option>
            </select>
          </div>
          <div className="form-group-block">
            <label className="form-label-title" htmlFor={`trans-take-${index}`}>
              Take Count
            </label>
            <input
              id={`trans-take-${index}`}
              type="number"
              className="form-text-input"
              min={1}
              value={data.splitTake !== undefined ? data.splitTake : 1}
              onChange={(e) => handleFieldChange('splitTake', parseInt(e.target.value, 10) || 1)}
              disabled={disabled}
              data-testid={`${testId}-splitTake-${index}`}
            />
          </div>
        </div>
      )}

      {data.operation === 'custom-js' && (
        <div className="form-group-block">
          <label className="form-label-title" htmlFor={`trans-js-${index}`}>
            Custom JS Snippet
          </label>
          <input
            id={`trans-js-${index}`}
            type="text"
            className="form-text-input form-text-input-mono"
            placeholder="return value.slice(0, 4);"
            value={data.customJs || ''}
            onChange={(e) => handleFieldChange('customJs', e.target.value)}
            disabled={disabled}
            data-testid={`${testId}-customJs-${index}`}
          />
        </div>
      )}
    </div>
  );
};
