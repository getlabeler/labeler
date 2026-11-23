import React from 'react';

export interface PredicateInputProps {
  value: string;
  /** The problem message to show, or undefined when the predicate is valid. */
  error?: string;
  /** Variables the predicate may use, without `$`. Shown as a hint. */
  declaredVariables: readonly string[];
  onChange: (value: string) => void;
  disabled?: boolean;
}

/**
 * Predicate text input for one action (specs/04-action/predicates/spec.md).
 * Pure: props and callbacks only. An empty value means the action always runs.
 */
export const PredicateInput: React.FC<PredicateInputProps> = ({
  value,
  error,
  declaredVariables,
  onChange,
  disabled = false,
}) => (
  <div className="form-field" style={{ marginTop: '8px' }}>
    <label htmlFor="input-action-predicate" className="form-label">
      Run only when (optional)
    </label>
    <input
      id="input-action-predicate"
      type="text"
      className={`form-text-input form-text-input-mono ${error ? 'is-invalid' : ''}`.trim()}
      placeholder="$ENV == 'prod' and not defined $DEBUG"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      disabled={disabled}
      aria-invalid={Boolean(error)}
      spellCheck={false}
      autoCapitalize="off"
      autoCorrect="off"
      autoComplete="off"
      aria-describedby="help-action-predicate"
      data-testid="input-action-predicate"
    />
    <small id="help-action-predicate" className="form-help-text" data-testid="help-action-predicate">
      Empty: the action always runs. Use ==, !=, contains, defined, and, or, xor, not and parentheses.
      {declaredVariables.length > 0
        ? ` Variables: ${declaredVariables.map((n) => `$${n}`).join(', ')}.`
        : ' No variables are declared yet.'}
    </small>
    {error && (
      <span className="form-error-msg" role="alert" data-testid="error-action-predicate">
        {error}
      </span>
    )}
  </div>
);
