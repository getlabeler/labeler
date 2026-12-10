import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { InfoTooltip } from '../atoms/InfoTooltip';
import {
  formatActionVariableToken,
  insertActionVariableToken,
} from './variable-token-insert';

export interface ActionVariableFieldError {
  message: string;
  testId?: string;
  className?: string;
}

export interface ActionVariableTextFieldProps {
  id: string;
  label: string;
  required?: boolean;
  value: string;
  placeholder?: string;
  inputTestId: string;
  error?: ActionVariableFieldError | null;
  declaredVariables: readonly string[];
  /** Initial tooltip open state (for Storybook previews only). */
  defaultTooltipOpen?: boolean;
  onChange: (nextValue: string) => void;
}

/**
 * Action text field with inline `{{$NAME}}` syntax help tooltip and quick-insert chips
 * (specs/06-user-interface/variable-syntax-help/spec.md).
 */
export const ActionVariableTextField: React.FC<ActionVariableTextFieldProps> = ({
  id,
  label,
  required = false,
  value,
  placeholder,
  inputTestId,
  error = null,
  declaredVariables,
  defaultTooltipOpen = false,
  onChange,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const hasFocusedRef = useRef(false);
  const pendingCaretRef = useRef<number | null>(null);
  const [insertSeq, setInsertSeq] = useState(0);

  const uniqueVariables = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const raw of declaredVariables) {
      const name = raw.trim();
      if (name && !seen.has(name)) {
        seen.add(name);
        list.push(name);
      }
    }
    return list;
  }, [declaredVariables]);

  const hasVariables = uniqueVariables.length > 0;

  useLayoutEffect(() => {
    if (pendingCaretRef.current === null) return;
    const caret = pendingCaretRef.current;
    pendingCaretRef.current = null;
    const input = inputRef.current;
    if (!input) return;
    input.focus();
    const clamped = Math.min(caret, input.value.length);
    input.setSelectionRange(clamped, clamped);
  }, [value, insertSeq]);

  const handleInsertVariable = (variableName: string) => {
    const input = inputRef.current;
    const selectionStart = hasFocusedRef.current ? input?.selectionStart : null;
    const selectionEnd = hasFocusedRef.current ? input?.selectionEnd : null;

    const { value: nextValue, caret } = insertActionVariableToken(
      value,
      variableName,
      selectionStart,
      selectionEnd,
    );

    pendingCaretRef.current = caret;
    setInsertSeq((seq) => seq + 1);
    onChange(nextValue);
  };

  return (
    <div className="form-field">
      <div className="form-label-row">
        <label htmlFor={id} className="form-label">
          {label}
          {required && (
            <>
              {' '}
              <span className="required-star">*</span>
            </>
          )}
        </label>
        <InfoTooltip
          ariaLabel="Variable syntax help"
          triggerTestId="btn-variable-syntax-help"
          tooltipTestId="tooltip-variable-syntax"
          defaultOpen={defaultTooltipOpen}
          fullWidth
        >
          <div className="info-tooltip-title">
            <span>Insert variable values</span>
            <span className="info-tooltip-badge">{'{{$VAR}}'}</span>
          </div>
          <p className="info-tooltip-body">
            Wrap any variable name in{' '}
            <code className="info-tooltip-code">{'{{$NAME}}'}</code> to insert its
            live value into this text.
          </p>
          <p className="info-tooltip-foot">
            {hasVariables ? (
              <>
                Missing variables show as blank. Conditions below use{' '}
                <code className="info-tooltip-code">$NAME</code> without braces.
              </>
            ) : (
              'Add an extraction in Stage 2 to declare variables first.'
            )}
          </p>
        </InfoTooltip>
      </div>

      <input
        ref={inputRef}
        id={id}
        type="text"
        className={`form-text-input ${error ? 'input-invalid' : ''}`}
        placeholder={placeholder}
        value={value}
        onFocus={() => {
          hasFocusedRef.current = true;
        }}
        onChange={(e) => onChange(e.target.value)}
        data-testid={inputTestId}
      />

      {error && (
        <span className={error.className ?? 'form-field-error'} data-testid={error.testId}>
          {error.message}
        </span>
      )}

      {hasVariables && (
        <div className="action-var-chips" data-testid="action-variable-chips">
          <span className="action-var-chips-label">Insert:</span>
          {uniqueVariables.map((name) => {
            const token = formatActionVariableToken(name);
            return (
              <button
                key={name}
                type="button"
                className="action-var-chip"
                aria-label={`Insert ${token}`}
                data-testid={`btn-insert-action-variable-${name}`}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handleInsertVariable(name)}
              >
                {token}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
