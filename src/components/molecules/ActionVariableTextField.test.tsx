import { describe, expect, it, mock } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { ActionVariableTextField } from './ActionVariableTextField';
import {
  formatActionVariableToken,
  insertActionVariableToken,
} from './variable-token-insert';

describe('variable-token-insert', () => {
  it('formats variable names as {{$NAME}}', () => {
    expect(formatActionVariableToken('ENV')).toBe('{{$ENV}}');
    expect(formatActionVariableToken('aws_region')).toBe('{{$aws_region}}');
  });

  it('appends to the end when the input has not been focused (null selection)', () => {
    expect(insertActionVariableToken('', 'ENV', null, null)).toEqual({
      value: '{{$ENV}}',
      caret: 8,
    });
    expect(insertActionVariableToken('PROD ', 'ENV', undefined, undefined)).toEqual({
      value: 'PROD {{$ENV}}',
      caret: 13,
    });
  });

  it('inserts at the caret with no extra spaces', () => {
    expect(insertActionVariableToken('[]', 'ENV', 1, 1)).toEqual({
      value: '[{{$ENV}}]',
      caret: 9,
    });
    expect(insertActionVariableToken('-prod', 'TENANT', 0, 0)).toEqual({
      value: '{{$TENANT}}-prod',
      caret: 11,
    });
    expect(insertActionVariableToken('()', 'ROLE', 1, 1)).toEqual({
      value: '({{$ROLE}})',
      caret: 10,
    });
  });

  it('replaces selected text when selectionStart !== selectionEnd', () => {
    expect(insertActionVariableToken('ENV: staging!', 'ENV', 5, 12)).toEqual({
      value: 'ENV: {{$ENV}}!',
      caret: 13,
    });
    expect(insertActionVariableToken('{{$ENV}}', 'ENV', 0, 8)).toEqual({
      value: '{{$ENV}}',
      caret: 8,
    });
  });

  it('clamps out-of-range selection bounds safely', () => {
    expect(insertActionVariableToken('abc', 'X', -4, 99)).toEqual({
      value: '{{$X}}',
      caret: 6,
    });
  });
});

describe('ActionVariableTextField markup', () => {
  it('renders tooltip trigger, input, and chips in declaration order when variables exist', () => {
    const html = renderToStaticMarkup(
      <ActionVariableTextField
        id="input-banner-text"
        label="Banner Text"
        required
        value=""
        placeholder="e.g. STAGING ENVIRONMENT"
        inputTestId="input-banner-text"
        declaredVariables={['ENV', 'ROLE', 'ENV']}
        onChange={mock()}
      />,
    );

    expect(html).toContain('data-testid="btn-variable-syntax-help"');
    expect(html).toContain('aria-label="Variable syntax help"');
    expect(html).toContain('data-testid="action-variable-chips"');
    expect(html).toContain('Insert:');
    expect(html).toContain('data-testid="btn-insert-action-variable-ENV"');
    expect(html).toContain('aria-label="Insert {{$ENV}}"');
    expect(html).toContain('data-testid="btn-insert-action-variable-ROLE"');
    expect(html).toContain('aria-label="Insert {{$ROLE}}"');
    // Deduplicated and in declaration order.
    expect(html.match(/btn-insert-action-variable-ENV/g)?.length).toBe(1);
    expect(html.indexOf('btn-insert-action-variable-ENV')).toBeLessThan(
      html.indexOf('btn-insert-action-variable-ROLE'),
    );
    // Logical focus order: tooltip trigger -> input -> chips.
    expect(html.indexOf('data-testid="btn-variable-syntax-help"')).toBeLessThan(
      html.indexOf('data-testid="input-banner-text"'),
    );
    expect(html.indexOf('data-testid="input-banner-text"')).toBeLessThan(
      html.indexOf('data-testid="action-variable-chips"'),
    );
  });

  it('omits chips and shows empty-state tooltip guidance when no variables are declared', () => {
    const html = renderToStaticMarkup(
      <ActionVariableTextField
        id="input-banner-text"
        label="Banner Text"
        required
        value=""
        placeholder="e.g. STAGING ENVIRONMENT"
        inputTestId="input-banner-text"
        declaredVariables={[]}
        defaultTooltipOpen
        onChange={mock()}
      />,
    );

    expect(html).not.toContain('action-variable-chips');
    expect(html).toContain('data-testid="tooltip-variable-syntax"');
    expect(html).toContain('Insert variable values');
    expect(html).toContain('{{$VAR}}');
    expect(html).toContain('{{$NAME}}');
    expect(html).toContain('Add an extraction in Stage 2 to declare variables first.');
    expect(html).not.toContain('Missing variables show as blank.');
  });

  it('shows declared-variable tooltip footer when variables are declared', () => {
    const html = renderToStaticMarkup(
      <ActionVariableTextField
        id="input-banner-text"
        label="Banner Text"
        required
        value=""
        inputTestId="input-banner-text"
        declaredVariables={['ENV']}
        defaultTooltipOpen
        onChange={mock()}
      />,
    );

    expect(html).toContain('Missing variables show as blank.');
    expect(html).toContain('$NAME');
    expect(html).toContain('without braces.');
    expect(html).not.toContain('Add an extraction in Stage 2');
  });

  it('places the validation error between the input and the quick-insert chips', () => {
    const html = renderToStaticMarkup(
      <ActionVariableTextField
        id="input-badge-text"
        label="Badge Text"
        required
        value=""
        placeholder="e.g. LIVE DB"
        inputTestId="input-badge-text"
        error={{ message: 'Badge text is required', testId: 'error-badge-text' }}
        declaredVariables={['ENV']}
        onChange={mock()}
      />,
    );

    const inputIdx = html.indexOf('data-testid="input-badge-text"');
    const errIdx = html.indexOf('data-testid="error-badge-text"');
    const chipsIdx = html.indexOf('data-testid="action-variable-chips"');
    expect(inputIdx).toBeGreaterThan(-1);
    expect(errIdx).toBeGreaterThan(inputIdx);
    expect(chipsIdx).toBeGreaterThan(errIdx);
  });
});
