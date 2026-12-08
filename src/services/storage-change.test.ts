import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import { getConfigurations, onStorageChange } from "./storage";
import type { Configuration } from "../schema/configuration";

/**
 * The side panel (onStorageChange) and the background's validated copy (getConfigurations)
 * must compute the same list after any change to the stored keys, or the side panel and the
 * page disagree about which configuration matches (content-script/task-02, review finding).
 */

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

const cfg = (id: string) => ({ id, name: id, triggers: [{ pattern: `${id}.test` }] });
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
  it("after storage.local.clear() (the source keys are removed)", async () => {
    store = {};
    const got = await fire({ configurations: { newValue: undefined } });
    expect(got).toEqual(await getConfigurations()); // []
  });

  it("after a legacy { labels: [...] } object is written to labeler_rules", async () => {
    store = { labeler_rules: { labels: [cfg("legacy")] } };
    const got = await fire({ labeler_rules: { newValue: store.labeler_rules } });
    expect(got).toEqual(await getConfigurations());
  });

  it("after labeler_rules changes while configurations holds other items (configurations wins)", async () => {
    store = { configurations: [cfg("modern")], labeler_rules: [cfg("legacy")] };
    const got = await fire({ labeler_rules: { newValue: store.labeler_rules } });
    expect(got).toEqual(await getConfigurations()); // [modern]
  });
});
