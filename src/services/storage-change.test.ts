import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import { getConfigurations, LIBRARY_KEY, onStorageChange } from "./storage";
import type { Configuration } from "../schema/configuration";
import { SCHEMA_VERSION } from "../schema/values";

type ChangeListener = (changes: Record<string, { newValue?: unknown }>, area: string) => void;
const g = globalThis as unknown as { chrome?: unknown };
const saved = g.chrome;
let store: Record<string, unknown>;
let listeners: ChangeListener[];
let warn: ReturnType<typeof spyOn>;

beforeEach(() => {
  store = {};
  listeners = [];
  warn = spyOn(console, "warn").mockImplementation(() => {});
  g.chrome = {
    runtime: { id: "test" },
    storage: {
      local: {
        get: async (keys: string | string[]) => {
          const out: Record<string, unknown> = {};
          for (const k of Array.isArray(keys) ? keys : [keys]) if (k in store) out[k] = structuredClone(store[k]);
          return out;
        },
      },
      onChanged: { addListener: (fn: ChangeListener) => listeners.push(fn), removeListener: () => {} },
    },
  };
});

afterEach(() => {
  warn.mockRestore();
  if (saved === undefined) delete g.chrome;
  else g.chrome = saved;
});

const cfg = (id: string): Configuration => ({
  id,
  name: id,
  triggers: [{ type: "host", pattern: `${id}.test` }],
});
const flush = () => new Promise((r) => setTimeout(r, 5));

async function fire(changes: Record<string, { newValue?: unknown }>): Promise<Configuration[] | "no callback"> {
  let got: Configuration[] | "no callback" = "no callback";
  const off = onStorageChange((c) => (got = c));
  for (const l of listeners) l(changes, "local");
  await flush();
  off();
  return got;
}

describe("onStorageChange agrees with getConfigurations", () => {
  it("after storage.local.clear() (the library key is removed)", async () => {
    store = {};
    const got = await fire({ [LIBRARY_KEY]: { newValue: undefined } });
    expect(got).toEqual(await getConfigurations());
    expect(got).toEqual([]);
  });

  it("after library changes with a valid v1 envelope", async () => {
    store = { [LIBRARY_KEY]: { schemaVersion: SCHEMA_VERSION, configurations: [cfg("modern")] } };
    const got = await fire({ [LIBRARY_KEY]: { newValue: store[LIBRARY_KEY] } });
    expect(got).toEqual(await getConfigurations());
    expect(got).toEqual([cfg("modern")]);
  });

  it("ignores changes to legacy or unrelated storage keys", async () => {
    store = { [LIBRARY_KEY]: { schemaVersion: SCHEMA_VERSION, configurations: [cfg("modern")] } };
    const got = await fire({ configurations: { newValue: [] }, labeler_rules: { newValue: [] } });
    expect(got).toBe("no callback");
  });
});
