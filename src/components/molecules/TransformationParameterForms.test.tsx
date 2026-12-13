import { describe, expect, it, mock } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Transformation } from '../../schema/configuration';
import { TransformationRow } from './TransformationRow';
import { changeOperation, findLookupRow, rowsToMap, validateSteps } from './transformation-editing';
import { LookupForm } from './TransformationParameterForms';

const render = (step: Transformation) =>
  renderToStaticMarkup(
    <TransformationRow step={step} position={1} availableVariables={['ENV']} onChange={mock()} onDelete={mock()} />
  );

describe('parameter forms', () => {
  it('split-take shows delimiter, side and count with the stored values', () => {
    const html = render({ id: 's', operation: 'split-take', sourceVariable: 'ENV', delimiter: '.', side: 'right', count: 2 });
    expect(html).toContain('data-testid="input-transformation-delimiter-s"');
    expect(html).toContain('value="."');
    expect(html).toContain('data-testid="select-transformation-side-s"');
    expect(html).toContain('data-testid="input-transformation-count-s"');
    expect(html).toContain('value="2"');
  });

  it('slice and truncate show their fields', () => {
    const slice = render({ id: 'a', operation: 'slice', sourceVariable: 'ENV', start: -4 });
    expect(slice).toContain('data-testid="input-transformation-start-a"');
    expect(slice).toContain('value="-4"');
    expect(slice).toContain('data-testid="input-transformation-end-a"');
    const trunc = render({ id: 'b', operation: 'truncate', sourceVariable: 'ENV', length: 15, suffix: '…' });
    expect(trunc).toContain('data-testid="input-transformation-length-b"');
    expect(trunc).toContain('value="15"');
    expect(trunc).toContain('value="…"');
  });

  it('truncate shows the default suffix when none is stored, and an empty field for an empty suffix', () => {
    const missing = render({ id: 'm', operation: 'truncate', sourceVariable: 'ENV' });
    expect(missing).toMatch(/data-testid="input-transformation-suffix-m"/);
    expect(missing).toMatch(/id="transformation-suffix-m"[^>]*value="\.\.\."/);
    const empty = render({ id: 'e', operation: 'truncate', sourceVariable: 'ENV', suffix: '' });
    expect(empty).toMatch(/id="transformation-suffix-e"[^>]*value=""/);
  });

  it('replace and replace-all show search and replacement', () => {
    for (const operation of ['replace', 'replace-all'] as const) {
      const html = render({ id: 'r', operation, sourceVariable: 'ENV', search: 'id_', replacement: '$1' });
      expect(html).toContain('data-testid="input-transformation-search-r"');
      expect(html).toContain('value="id_"');
      expect(html).toContain('data-testid="input-transformation-replacement-r"');
      expect(html).toContain('value="$1"');
    }
  });

  it('lookup shows one row per key, the default and case sensitivity', () => {
    const html = render({
      id: 'l',
      operation: 'lookup',
      sourceVariable: 'ENV',
      map: { dev: 'DEV', qa: 'QA' },
      default: 'PROD',
      caseSensitive: true,
    });
    expect(html).toContain('data-testid="lookup-row-l-0"');
    expect(html).toContain('data-testid="lookup-row-l-1"');
    expect(html).toContain('value="dev"');
    expect(html).toContain('value="QA"');
    expect(html).toContain('data-testid="input-lookup-default-l"');
    expect(html).toContain('value="PROD"');
    expect(html).toContain('data-testid="checkbox-lookup-case-sensitive-l" checked=""');
    expect(html).not.toContain('error-lookup-l');
  });

  it('coalesce shows fallback variable rows and skipEmpty checkbox', () => {
    const html = renderToStaticMarkup(
      <TransformationRow
        step={{
          id: 'c',
          operation: 'coalesce',
          sourceVariable: 'PRIMARY',
          others: ['SECONDARY', 'TERTIARY'],
          targetVariable: 'RESULT',
          skipEmpty: true,
        }}
        position={1}
        availableVariables={['PRIMARY', 'SECONDARY', 'TERTIARY']}
        onChange={mock()}
        onDelete={mock()}
      />
    );
    expect(html).toContain('data-testid="coalesce-others-c"');
    expect(html).toContain('data-testid="select-coalesce-other-c-0"');
    expect(html).toContain('data-testid="select-coalesce-other-c-1"');
    expect(html).toContain('data-testid="btn-add-coalesce-other-c"');
    expect(html).toContain('data-testid="checkbox-coalesce-skip-empty-c" checked=""');
  });
});

describe('coalesce validation and changeOperation', () => {
  it('validates fallback variables in coalesce steps', () => {
    expect(
      validateSteps(['PRIMARY', 'SECONDARY'], [
        { id: 'c1', operation: 'coalesce', sourceVariable: 'PRIMARY', others: ['SECONDARY'], targetVariable: 'OUT' },
      ])
    ).toEqual({});
    expect(
      validateSteps(['PRIMARY'], [
        { id: 'c2', operation: 'coalesce', sourceVariable: 'PRIMARY', others: ['MISSING'] },
      ]).c2
    ).toContain('$MISSING does not exist');
    expect(
      validateSteps(['PRIMARY'], [
        { id: 'c3', operation: 'coalesce', sourceVariable: 'PRIMARY', others: [''] },
      ]).c3
    ).toContain('fallback variable');
  });

  it('seeds coalesce with one fallback row on changeOperation', () => {
    const next = changeOperation({ id: 't', operation: 'to-upper', sourceVariable: 'ENV' }, 'coalesce');
    expect(next).toEqual({ id: 't', operation: 'coalesce', sourceVariable: 'ENV', others: [''] });
  });
});

describe('regex-replace form and validation', () => {
  it('shows pattern, replacement and flags; flags show g when none are stored', () => {
    const html = render({ id: 'x', operation: 'regex-replace', sourceVariable: 'ENV', pattern: '^v(\\d+)', replacement: 'v$1' });
    expect(html).toContain('data-testid="input-transformation-pattern-x"');
    expect(html).toContain('data-testid="input-transformation-replacement-x"');
    expect(html).toContain('data-testid="input-transformation-flags-x" value="g"');
    expect(html).toContain('Lookahead, lookbehind and \\1 backreferences');
  });
  it('an empty flags value is kept (first match only)', () => {
    const html = render({ id: 'x', operation: 'regex-replace', sourceVariable: 'ENV', pattern: 'a', flags: '' });
    expect(html).toContain('data-testid="input-transformation-flags-x" value=""');
  });
  it('validateSteps reports an invalid or unsupported pattern with its reason, and accepts a valid one', () => {
    const step = (pattern: string, flags?: string) =>
      ({ id: 'r', operation: 'regex-replace', sourceVariable: 'ENV', pattern, ...(flags === undefined ? {} : { flags }) }) as Transformation;
    expect(validateSteps(['ENV'], [step('([a-z')]).r).toContain('Invalid regular expression');
    expect(validateSteps(['ENV'], [step('a(?=b)')]).r).toContain('Lookahead');
    expect(validateSteps(['ENV'], [step('a', 'y')]).r).toBeDefined();
    expect(validateSteps(['ENV'], [step('^v(\\d+)')])).toEqual({});
    expect(validateSteps(['ENV'], [step('')])).toEqual({});
    expect(validateSteps(['ENV'], [step('', 'y')]).r).toBeDefined();
  });
});

describe('decoding forms', () => {
  it('url-decode shows the plusAsSpace checkbox', () => {
    const off = render({ id: 'u', operation: 'url-decode', sourceVariable: 'ENV' });
    expect(off).toContain('data-testid="checkbox-transformation-plus-as-space-u"');
    expect(off).not.toContain('data-testid="checkbox-transformation-plus-as-space-u" checked=""');
    const on = render({ id: 'u', operation: 'url-decode', sourceVariable: 'ENV', plusAsSpace: true });
    expect(on).toContain('data-testid="checkbox-transformation-plus-as-space-u" checked=""');
  });
  it('base64-decode explains that a JWT signature is not verified', () => {
    const html = render({ id: 'b', operation: 'base64-decode', sourceVariable: 'ENV' });
    expect(html).toContain('data-testid="note-transformation-base64-b"');
    expect(html).toContain('signature is not verified');
  });
});

describe('rowsToMap', () => {
  it('keeps row order and only the first row of an exact duplicate key', () => {
    const { map, duplicates } = rowsToMap([
      { key: 'dev', value: '1' },
      { key: 'qa', value: '2' },
      { key: 'dev', value: '3' },
    ]);
    expect(map).toEqual({ dev: '1', qa: '2' });
    expect(Object.keys(map)).toEqual(['dev', 'qa']);
    expect(duplicates).toEqual(['dev']);
  });
  it('keys that differ only in case are both kept (the engine uses the first match)', () => {
    expect(rowsToMap([{ key: 'Prod', value: 'a' }, { key: 'prod', value: 'b' }]).map).toEqual({ Prod: 'a', prod: 'b' });
  });
  it('treats "__proto__" and "toString" as normal keys, including duplicates', () => {
    const { map } = rowsToMap([{ key: 'toString', value: 'x' }]);
    expect(Object.prototype.hasOwnProperty.call(map, 'toString')).toBe(true);
    const proto = rowsToMap([{ key: '__proto__', value: 'P' }, { key: '__proto__', value: 'Q' }]);
    expect(Object.prototype.hasOwnProperty.call(proto.map, '__proto__')).toBe(true);
    expect(Object.getPrototypeOf(proto.map)).toBe(Object.prototype);
    expect(JSON.stringify(proto.map)).toBe('{"__proto__":"P"}');
    expect(proto.duplicates).toEqual(['__proto__']);
  });
});

describe('changeOperation seeds required parameters', () => {
  const base: Transformation = { id: 't', operation: 'to-upper', sourceVariable: 'ENV' };
  it('a new replace or lookup step is valid at once', () => {
    for (const op of ['replace', 'replace-all', 'lookup'] as const) {
      const next = changeOperation(base, op);
      expect(validateSteps(['ENV'], [next])).toEqual({});
    }
    expect(changeOperation(base, 'lookup')).toEqual({ id: 't', operation: 'lookup', sourceVariable: 'ENV', map: {} });
  });
});

describe('findLookupRow (lookup key rules)', () => {
  const rows = [
    { key: '999', value: '@other' },
    { key: 'Prod', value: 'Production' },
    { key: 'prod', value: 'second' },
  ];

  it('finds the first row that matches case-insensitively by default', () => {
    expect(findLookupRow(rows, 'PROD', false)).toBe(1);
  });

  it('matches only the exact case when caseSensitive is true', () => {
    expect(findLookupRow(rows, 'prod', true)).toBe(2);
    expect(findLookupRow(rows, 'PROD', true)).toBe(-1);
  });

  it('does not trim the key or the value', () => {
    expect(findLookupRow([{ key: ' 123', value: '' }], '123', false)).toBe(-1);
  });
});

describe('LookupForm "Add current value" (tab-context spec rule 11)', () => {
  const step = (map: Record<string, string>, extra: Partial<Transformation> = {}) =>
    ({ id: 'handle', operation: 'lookup', sourceVariable: 'X_ID', map, ...extra }) as Transformation;
  const render = (props: Partial<React.ComponentProps<typeof LookupForm>> & { step: Transformation }) =>
    renderToStaticMarkup(<LookupForm onChange={() => {}} {...props} />);

  it('shows the full value in the mode add when no row matches', () => {
    const value = '1234567890123456789012345678901234567890';
    const html = render({ step: step({ '999': '@other' }), currentInput: value });
    expect(html).toContain('data-testid="btn-add-current-to-lookup-handle"');
    expect(html).toContain('data-state="add"');
    expect(html).toContain(`Add current value (<span class="lookup-current-value">${value}</span>)`);
  });

  it('is in the mode exists when a row matches with the lookup key rules', () => {
    const html = render({ step: step({ Prod: 'Production' }), currentInput: 'PROD' });
    expect(html).toContain('data-state="exists"');
    expect(html).toContain('Go to current value (');
  });

  it('is in the mode add when caseSensitive is true and only the case differs', () => {
    const html = render({ step: step({ Prod: 'Production' }, { caseSensitive: true }), currentInput: 'PROD' });
    expect(html).toContain('data-state="add"');
  });

  it('is not rendered without a current value', () => {
    expect(render({ step: step({}) })).not.toContain('btn-add-current-to-lookup');
    expect(render({ step: step({}), currentInput: '' })).not.toContain('btn-add-current-to-lookup');
  });

  it('is not rendered when the form is disabled', () => {
    expect(render({ step: step({}), currentInput: '123', disabled: true })).not.toContain(
      'btn-add-current-to-lookup'
    );
  });

  it('reaches the lookup form through TransformationRow', () => {
    const html = renderToStaticMarkup(
      <TransformationRow
        step={step({})}
        position={1}
        availableVariables={['X_ID']}
        currentInput="123"
        onChange={() => {}}
        onDelete={() => {}}
      />
    );
    expect(html).toContain('data-testid="btn-add-current-to-lookup-handle"');
  });
});

