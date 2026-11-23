import { describe, expect, test } from 'bun:test';
import type { Transformation } from '../../schema/configuration';
import {
  availableVariables,
  bareName,
  changeOperation,
  changeTarget,
  createStep,
  moveStep,
  newStepId,
  validateSteps,
} from './transformation-editing';

const s = (step: Partial<Transformation> & { id: string }): Transformation =>
  ({ operation: 'to-upper', sourceVariable: 'ENV', ...step }) as Transformation;

describe('availableVariables', () => {
  const steps = [
    s({ id: 'a', sourceVariable: 'ENV', targetVariable: 'ENV_UP' }),
    s({ id: 'b', sourceVariable: 'ENV_UP' }),
    s({ id: 'c', sourceVariable: 'ROLE', targetVariable: 'ROLE_UP' }),
  ];
  test('extraction targets first, then the outputs of earlier steps only', () => {
    expect(availableVariables(['ENV', 'ROLE'], steps, 0)).toEqual(['ENV', 'ROLE']);
    expect(availableVariables(['ENV', 'ROLE'], steps, 1)).toEqual(['ENV', 'ROLE', 'ENV_UP']);
    expect(availableVariables(['ENV', 'ROLE'], steps, 3)).toEqual(['ENV', 'ROLE', 'ENV_UP', 'ROLE_UP']);
  });
  test('an in-place step adds no name, so an unknown source never becomes available', () => {
    const typo = [s({ id: 'a', sourceVariable: 'TYPO' }), s({ id: 'b', sourceVariable: 'TYPO' })];
    expect(availableVariables([], typo, 1)).toEqual([]);
    expect(validateSteps([], typo).b).toContain('$TYPO does not exist');
  });
  test('accepts $ names from extractions and skips blanks and invalid names', () => {
    expect(availableVariables(['$ENV', ' ', '', '1X', 'ENV'], [], 0)).toEqual(['ENV']);
  });
});

describe('createStep', () => {
  test('appends a to-upper step on the last available variable, with a unique id', () => {
    const first = createStep(['ENV', 'ROLE'], []);
    expect(first).toMatchObject({ operation: 'to-upper', sourceVariable: 'ROLE' });
    const second = createStep(['ENV'], [s({ id: 'x', targetVariable: 'LABEL' })]);
    expect(second.sourceVariable).toBe('LABEL');
    expect(first.id).not.toBe(second.id);
  });
  test('has an empty source when no variable exists yet', () => {
    expect(createStep([], []).sourceVariable).toBe('');
  });
  test('ids are unique across many calls in the same millisecond', () => {
    const ids = new Set(Array.from({ length: 500 }, () => newStepId(1)));
    expect(ids.size).toBe(500);
  });
});

describe('changeOperation and changeTarget', () => {
  test('changing the operation removes the parameters of the old operation', () => {
    const split = { id: 't', operation: 'split-take', sourceVariable: 'A', targetVariable: 'B', delimiter: '.', count: 2 } as Transformation;
    expect(changeOperation(split, 'trim')).toEqual({ id: 't', operation: 'trim', sourceVariable: 'A', targetVariable: 'B' });
  });
  test('an empty target means in place; a $ prefix is removed', () => {
    const step = s({ id: 't', targetVariable: 'OLD' });
    expect(changeTarget(step, '  ')).toEqual({ id: 't', operation: 'to-upper', sourceVariable: 'ENV' });
    expect(changeTarget(step, '$NEW').targetVariable).toBe('NEW');
    expect('targetVariable' in changeTarget(step, '$')).toBe(false);
    expect(validateSteps(['ENV'], [changeTarget(step, ' $ ')])).toEqual({});
  });
  test('bareName removes one leading $', () => {
    expect(bareName('$ENV')).toBe('ENV');
    expect(bareName('ENV')).toBe('ENV');
  });
});

describe('validateSteps', () => {
  test('a valid list has no errors', () => {
    expect(validateSteps(['ENV'], [s({ id: 'a', targetVariable: 'UP' }), s({ id: 'b', sourceVariable: 'UP' })])).toEqual({});
  });
  test('reports a missing source, an unknown source, a later-step source and a bad target', () => {
    const errors = validateSteps(
      ['ENV'],
      [
        s({ id: 'a', sourceVariable: '' }),
        s({ id: 'b', sourceVariable: 'GONE' }),
        s({ id: 'c', sourceVariable: 'LATER' }),
        s({ id: 'd', targetVariable: '1BAD' }),
        s({ id: 'e', targetVariable: 'LATER' }),
      ]
    );
    expect(Object.keys(errors).sort()).toEqual(['a', 'b', 'c', 'd']);
    expect(errors.a).toBe('Select a source variable.');
    expect(errors.b).toContain('$GONE does not exist');
    expect(errors.c).toContain('$LATER does not exist');
  });
  test('reports a duplicate id and a step the schema rejects', () => {
    const dup = validateSteps(['ENV'], [s({ id: 'a' }), s({ id: 'a' })]);
    expect(dup.a).toContain('same id');
    const bad = validateSteps(['ENV'], [{ id: 'z', operation: 'truncate', sourceVariable: 'ENV', length: 0 } as Transformation]);
    expect(bad.z).toBeDefined();
  });
});

describe('moveStep', () => {
  test('moves one step and keeps the others in order', () => {
    const steps = [s({ id: 'a' }), s({ id: 'b' }), s({ id: 'c' })];
    expect(moveStep(steps, 0, 2).map((x) => x.id)).toEqual(['b', 'c', 'a']);
    expect(steps.map((x) => x.id)).toEqual(['a', 'b', 'c']);
  });
});
