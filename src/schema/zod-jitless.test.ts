import { afterEach, describe, expect, it } from 'bun:test';
import { z } from 'zod';
// Importing the schemas must switch zod to jitless mode for the whole bundle.
import './configuration';
import './configuration-file';
import './labeler-rules';

/**
 * zod v4 compiles a fast parser with `new Function(...)` and probes for eval support the
 * same way. Store review scanners flag eval, and the extension CSP blocks it. With
 * `jitless` on, zod must never call the Function constructor.
 *
 * zod reads `jitless` and runs the eval probe when a schema is CREATED, and caches the
 * compiled parser on the schema after its first parse. So these tests create fresh schemas
 * inside the counter: a shared schema that other test files already parsed would pass
 * even with jit on.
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

  it('turns on jitless mode when the schemas are imported', () => {
    expect(z.config().jitless).toBe(true);
  });

  it('creates and parses object schemas without calling the Function constructor', () => {
    const calls = countFunctionConstructorCalls(() => {
      const schema = z.object({
        name: z.string(),
        nested: z.object({ count: z.number() }),
        items: z.array(z.object({ id: z.string() })),
      });
      expect(schema.parse({ name: 'a', nested: { count: 1 }, items: [{ id: 'x' }] })).toEqual({
        name: 'a',
        nested: { count: 1 },
        items: [{ id: 'x' }],
      });
    });
    expect(calls).toBe(0);
  });
});
