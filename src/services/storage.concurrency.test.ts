import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import {
  addConfiguration,
  cloneConfiguration,
  deleteConfiguration,
  getConfigurations,
  importConfig,
  onStorageChange,
  updateConfiguration,
  updateLabel,
} from "./storage";
import type { Configuration } from "../schema/configuration";

/**
 * Asynchronous chrome.storage.local mock. Every get/set waits a few
 * milliseconds, as the real API does, so overlapping read-modify-write
 * sequences interleave and a lost update becomes visible.
 */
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
        get: async (keys: string[]) => {
          await delay();
          const out: Record<string, unknown> = {};
          for (const k of keys) {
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
    isActive: true,
    triggers: [{ type: "domain", pattern: `${id}.example.com` }],
    extractions: [],
    transformations: [],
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
    // Both storage keys stay in sync.
    expect((store.labeler_rules as unknown[]).length).toBe(10);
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

  it("keeps every effect when add, clone, updateLabel and a merge import overlap", async () => {
    await addConfiguration(makeConfig("base"));

    await Promise.all([
      addConfiguration(makeConfig("added")),
      cloneConfiguration("base"),
      updateLabel("base", { name: "Base renamed" }),
      importConfig(JSON.stringify({ configurations: [makeConfig("imported")] }), "merge"),
    ]);

    const all = await getConfigurations();
    const names = all.map((c) => c.name).sort();
    expect(all.length).toBe(4);
    expect(names).toContain("Base renamed");
    expect(names).toContain("added");
    expect(names).toContain("imported");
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
        configurations: [makeConfig("ok"), { id: "bad", name: "Bad", triggers: "not-an-array" }],
      });
      // The listener reads storage again (both keys), so the callback comes asynchronously.
      await new Promise((r) => setTimeout(r, 5));
    } finally {
      console.warn = originalWarn;
      unsubscribe();
    }

    expect(received.length).toBe(1);
    expect(received[0].map((c) => c.id)).toEqual(["ok"]);
  });
});
