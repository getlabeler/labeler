import { afterEach, describe, expect, it } from 'bun:test';
import { z } from 'zod';
// Importing the schemas must switch zod to jitless mode for the whole bundle.
import { configurationSchema } from './configuration';

/**
 * zod v4 compiles a fast parser with `new Function(...)` and probes for eval support the
 * same way. Store review scanners flag eval, and the extension CSP blocks it. With
 * `jitless` on, zod must never call the Function constructor.
 */
describe('zod jitless mode', () => {
  const RealFunction = globalThis.Function;
  afterEach(() => {
    globalThis.Function = RealFunction;
  });

  const countFunctionConstructorCalls = (run: () => void): number => {
    let calls = 0;
    globalThis.Function = new Proxy(RealFunction, {
      construct(target, args) {
        calls += 1;
        return Reflect.construct(target, args);
      },
      apply(target, thisArg, args) {
        calls += 1;
        return Reflect.apply(target, thisArg, args);
      },
    });
    try {
      run();
    } finally {
      globalThis.Function = RealFunction;
    }
    return calls;
  };

  it('parses an object schema without calling the Function constructor', () => {
    // A fresh schema, so no fast path is cached from an earlier parse.
    const schema = z.object({ name: z.string(), count: z.number() });
    const calls = countFunctionConstructorCalls(() => {
      expect(schema.parse({ name: 'a', count: 1 })).toEqual({ name: 'a', count: 1 });
    });
    expect(calls).toBe(0);
  });

  it('parses a configuration without calling the Function constructor', () => {
    const calls = countFunctionConstructorCalls(() => {
      configurationSchema.safeParse({ id: 'c1', name: 'C1', triggers: [], actions: [] });
    });
    expect(calls).toBe(0);
  });
});
