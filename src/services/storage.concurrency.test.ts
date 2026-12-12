import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import {
  addConfiguration,
  appendSharedConfiguration,
  cloneConfiguration,
  deleteConfiguration,
  getConfigurations,
  LIBRARY_KEY,
  onStorageChange,
  updateConfiguration,
} from "./storage";
import type { Configuration } from "../schema/configuration";
import { SCHEMA_VERSION } from "../schema/values";

type ChangeListener = (changes: Record<string, { newValue?: unknown; oldValue?: unknown }>, areaName: string) => void;

let store: Record<string, unknown> = {};
let listeners: ChangeListener[] = [];
let failNextSet = false;

const delay = () => new Promise((resolve) => setTimeout(resolve, 1 + Math.floor(Math.random() * 5)));

function installChromeMock() {
  store = {};
  listeners = [];
  failNextSet = false;
  (globalThis as unknown as { chrome: unknown }).chrome = {
    storage: {
      local: {
        get: async (keys: string | string[]) => {
          await delay();
          const out: Record<string, unknown> = {};
          for (const k of Array.isArray(keys) ? keys : [keys]) {
            if (k in store) out[k] = structuredClone(store[k]);
          }
          return out;
        },
        set: async (items: Record<string, unknown>) => {
          await delay();
          if (failNextSet) {
            failNextSet = false;
            throw new Error("QUOTA_BYTES quota exceeded");
          }
          const changes: Record<string, { newValue?: unknown; oldValue?: unknown }> = {};
          for (const [k, v] of Object.entries(items)) {
            changes[k] = { oldValue: store[k], newValue: structuredClone(v) };
            store[k] = structuredClone(v);
          }
          for (const l of listeners) l(changes, "local");
        },
      },
      onChanged: {
        addListener: (l: ChangeListener) => listeners.push(l),
        removeListener: (l: ChangeListener) => {
          listeners = listeners.filter((x) => x !== l);
        },
      },
    },
  };
}

function makeConfig(id: string, name = id): Configuration {
  return {
    id,
    name,
    enabled: true,
    triggers: [{ type: "host", pattern: `${id}.example.com` }],
    actions: [{ type: "banner", text: name }],
  };
}

describe("Storage writes are serialized (lost-update race)", () => {
  const g = globalThis as unknown as { chrome?: unknown };
  let savedChrome: unknown;

  beforeEach(() => {
    savedChrome = g.chrome;
    installChromeMock();
  });

  afterEach(() => {
    if (savedChrome === undefined) delete g.chrome;
    else g.chrome = savedChrome;
  });

  it("keeps all 10 configurations when addConfiguration is called 10 times concurrently", async () => {
    const ids = Array.from({ length: 10 }, (_, i) => `cfg-${i}`);
    await Promise.all(ids.map((id) => addConfiguration(makeConfig(id))));

    const all = await getConfigurations();
    expect(all.map((c) => c.id).sort()).toEqual([...ids].sort());
    expect((store[LIBRARY_KEY] as { schemaVersion: number; configurations: unknown[] }).configurations).toHaveLength(10);
  });

  it("keeps both effects when an update and a delete overlap", async () => {
    await addConfiguration(makeConfig("a"));
    await addConfiguration(makeConfig("b"));

    await Promise.all([
      updateConfiguration("a", { name: "A renamed" }),
      deleteConfiguration("b"),
    ]);

    const all = await getConfigurations();
    expect(all.map((c) => c.id)).toEqual(["a"]);
    expect(all[0].name).toBe("A renamed");
  });

  it("keeps every effect when add, clone, update and appendShared overlap", async () => {
    await addConfiguration(makeConfig("base"));

    await Promise.all([
      addConfiguration(makeConfig("added")),
      cloneConfiguration("base"),
      updateConfiguration("base", { name: "Base renamed" }),
      appendSharedConfiguration(makeConfig("shared"), true),
    ]);

    const all = await getConfigurations();
    const names = all.map((c) => c.name).sort();
    expect(all.length).toBe(4);
    expect(names).toContain("Base renamed");
    expect(names).toContain("added");
    expect(names).toContain("shared");
    expect(names.some((n) => n.endsWith("(copy)"))).toBe(true);
  });

  it("does not block later writes after a failed write", async () => {
    failNextSet = true;
    const first = addConfiguration(makeConfig("fails"));
    const second = addConfiguration(makeConfig("succeeds"));

    await expect(first).rejects.toThrow("QUOTA_BYTES");
    await second;

    const all = await getConfigurations();
    expect(all.map((c) => c.id)).toEqual(["succeeds"]);
  });

  it("onStorageChange passes only valid configurations to the callback", async () => {
    const received: Configuration[][] = [];
    const unsubscribe = onStorageChange((configs) => received.push(configs));

    const originalWarn = console.warn;
    console.warn = () => {};
    try {
      await (globalThis as unknown as { chrome: typeof chrome }).chrome.storage.local.set({
        [LIBRARY_KEY]: {
          schemaVersion: SCHEMA_VERSION,
          configurations: [makeConfig("ok"), { id: "bad", name: "Bad", triggers: "not-an-array" }],
        },
      });
      await new Promise((r) => setTimeout(r, 15));
    } finally {
      console.warn = originalWarn;
      unsubscribe();
    }

    expect(received.length).toBe(1);
    expect(received[0].map((c) => c.id)).toEqual(["ok"]);
  });
});
