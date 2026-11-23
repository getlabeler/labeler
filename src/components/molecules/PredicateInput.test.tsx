import { describe, expect, it, mock } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { PredicateInput } from './PredicateInput';
import { ActionListItem } from './ActionListItem';

describe('PredicateInput', () => {
  it('renders the input, the hint with declared variables and no error when valid', () => {
    const html = renderToStaticMarkup(
      <PredicateInput value="$ENV == 'prod'" declaredVariables={['ENV', 'ROLE']} onChange={mock()} />
    );
    expect(html).toContain('data-testid="input-action-predicate"');
    expect(html).toContain('Variables: $ENV, $ROLE.');
    expect(html).not.toContain('data-testid="error-action-predicate"');
  });

  it('renders the error state', () => {
    const html = renderToStaticMarkup(
      <PredicateInput value="$EVN == 'x'" error="Undeclared variable: $EVN." declaredVariables={[]} onChange={mock()} />
    );
    expect(html).toContain('is-invalid');
    expect(html).toContain('aria-invalid="true"');
    expect(html).toContain('data-testid="error-action-predicate"');
    expect(html).toContain('Undeclared variable: $EVN.');
    expect(html).toContain('No variables are declared yet.');
  });
});

describe('ActionListItem conditional marker', () => {
  const base = { type: 'banner', position: 'top', content: 'X', color: '#000' } as const;
  it('shows the marker only for an action with a non-empty predicate', () => {
    const conditional = renderToStaticMarkup(
      <ActionListItem action={{ ...base, predicate: "$ENV == 'prod'" }} index={0} position={1} onEdit={mock()} onDelete={mock()} />
    );
    expect(conditional).toContain('data-testid="action-conditional-0"');
    // The predicate line shows the full expression.
    expect(conditional).toContain('$ENV == &#x27;prod&#x27;');
    const always = renderToStaticMarkup(
      <ActionListItem action={{ ...base, predicate: '  ' }} index={0} position={1} onEdit={mock()} onDelete={mock()} />
    );
    expect(always).not.toContain('action-conditional-0');
  });
});
