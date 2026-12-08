import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import {
  createValidatedCopyPublisher,
  isSourceChange,
  startValidatedCopyPublisher,
  type PublisherDeps,
} from "./validated-copy-publisher";
import { PUBLISH_CONFIGURATIONS_MESSAGE, VALIDATED_COPY_KEY, type ValidatedCopy } from "../services/validated-copy";
import type { Configuration } from "../schema/configuration";

type ChangeListener = (changes: Record<string, unknown>, area: string) => void;
type MessageListener = (message: unknown, sender: unknown, sendResponse: (r: unknown) => void) => unknown;

const g = globalThis as unknown as { chrome?: unknown };
const savedChrome = g.chrome;

let store: Record<string, unknown>;
let sets: Array<Record<string, unknown>>;
let changeListeners: ChangeListener[];
let messageListeners: MessageListener[];
let error: ReturnType<typeof spyOn>;
let warn: ReturnType<typeof spyOn>;

beforeEach(() => {
  store = {};
  sets = [];
  changeListeners = [];
  messageListeners = [];
  error = spyOn(console, "error").mockImplementation(() => {});
  warn = spyOn(console, "warn").mockImplementation(() => {});
  g.chrome = {
    runtime: { id: "test", onMessage: { addListener: (fn: MessageListener) => messageListeners.push(fn) } },
    storage: {
      local: {
        get: async (keys: string | string[]) => {
          const out: Record<string, unknown> = {};
          for (const k of Array.isArray(keys) ? keys : [keys]) if (k in store) out[k] = structuredClone(store[k]);
          return out;
        },
        set: async (items: Record<string, unknown>) => {
          sets.push(structuredClone(items));
          Object.assign(store, structuredClone(items));
        },
      },
      onChanged: { addListener: (fn: ChangeListener) => changeListeners.push(fn) },
    },
  };
});

afterEach(() => {
  error.mockRestore();
  warn.mockRestore();
  if (savedChrome === undefined) delete g.chrome;
  else g.chrome = savedChrome;
});

const flush = async () => {
  for (let i = 0; i < 10; i++) await new Promise((r) => setTimeout(r, 0));
};

describe("publisher with the real schemas", () => {
  it("writes the schema output: defaults filled in, unknown keys dropped, invalid items skipped", async () => {
    store.configurations = [
      { id: "a", name: "A", triggers: [{ pattern: "a.test" }], unknownKey: "dropped" },
      { id: "no-name" }, // invalid: name is required
      { id: "b", name: "B", isActive: false, actions: [{ type: "banner", content: "B" }] },
    ];
    await createValidatedCopyPublisher().publish();

    const copy = store[VALIDATED_COPY_KEY] as ValidatedCopy;
    expect(copy.version).toBe(1);
    expect(copy.configurations.map((c) => c.id)).toEqual(["a", "b"]);
    expect(copy.configurations[0]).toMatchObject({
      isActive: true,
      triggers: [{ type: "domain", pattern: "a.test" }],
      extractions: [],
      transformations: [],
      actions: [],
    });
    expect(copy.configurations[0]).not.toHaveProperty("unknownKey");
    expect(copy.configurations[1].isActive).toBe(false);
    // The source is never changed.
    expect((store.configurations as unknown[]).length).toBe(3);
  });

  it("normalizes a legacy Label stored under labeler_rules with the labels root key", async () => {
    // A legacy Label (empty name, so only the Label schema accepts it) as storage.test.ts stores it.
    store.labeler_rules = {
      labels: [
        {
          id: "legacy",
          name: "",
          rules: [{ dataSource: "hostname", accessor: "", operator: "=", value: "legacy.test" }],
          uiLabels: { banners: [] },
        },
      ],
    };
    await createValidatedCopyPublisher().publish();
    const copy = store[VALIDATED_COPY_KEY] as ValidatedCopy;
    expect(copy.configurations.map((c) => c.id)).toEqual(["legacy"]);
    expect(copy.configurations[0].isActive).toBe(true);
  });

  it("writes an empty copy when nothing is stored", async () => {
    await createValidatedCopyPublisher().publish();
    expect(store[VALIDATED_COPY_KEY]).toEqual({ version: 1, configurations: [] });
  });
});

describe("publisher scheduling", () => {
  function fakeDeps(configs: () => Configuration[]) {
    let stored: unknown;
    const writes: ValidatedCopy[] = [];
    let reads = 0;
    const deps: PublisherDeps = {
      readConfigurations: async () => {
        reads++;
        // Read first, then wait: a change made during the run is not in this read.
        const snapshot = configs();
        await new Promise((r) => setTimeout(r, 5));
        return snapshot;
      },
      readStored: async () => stored,
      write: async (copy) => {
        writes.push(copy);
        stored = structuredClone(copy);
      },
    };
    return { deps, writes, reads: () => reads };
  }
  const cfg = (id: string) => ({ id, name: id }) as Configuration;

  it("does not write an unchanged copy", async () => {
    const { deps, writes } = fakeDeps(() => [cfg("a")]);
    const publisher = createValidatedCopyPublisher(deps);
    await publisher.publish();
    await publisher.publish();
    expect(writes).toHaveLength(1);
  });

  it("coalesces calls made during a run into one more run that reads the latest state", async () => {
    let current = [cfg("v1")];
    const { deps, writes, reads } = fakeDeps(() => current);
    const publisher = createValidatedCopyPublisher(deps);
    const first = publisher.publish();
    current = [cfg("v2")];
    const second = publisher.publish();
    current = [cfg("v3")];
    const third = publisher.publish();
    await Promise.all([first, second, third]);
    expect(reads()).toBe(2); // the first run, then one run for both later calls
    expect(writes.at(-1)!.configurations.map((c) => c.id)).toEqual(["v3"]);
  });

  it("every caller's promise resolves only after a run that started after its call", async () => {
    let current = [cfg("v1")];
    const { deps, writes, reads } = fakeDeps(() => current);
    const publisher = createValidatedCopyPublisher(deps);
    void publisher.publish(); // this run reads v1
    current = [cfg("v2")];
    await publisher.publish(); // must wait for a second run, which reads v2
    expect(reads()).toBe(2);
    expect(writes.map((w) => w.configurations.map((c) => c.id))).toEqual([["v1"], ["v2"]]);
  });

  it("reports a failed publish as false and a good one as true", async () => {
    let fail = true;
    const { deps } = fakeDeps(() => {
      if (fail) throw new Error("QUOTA_BYTES quota exceeded");
      return [cfg("ok")];
    });
    const publisher = createValidatedCopyPublisher(deps);
    expect(await publisher.publish()).toBe(false);
    fail = false;
    expect(await publisher.publish()).toBe(true);
  });

  it("logs a failed run and keeps working", async () => {
    let fail = true;
    const { deps, writes } = fakeDeps(() => {
      if (fail) throw new Error("storage broken");
      return [cfg("ok")];
    });
    const publisher = createValidatedCopyPublisher(deps);
    await publisher.publish();
    expect(error).toHaveBeenCalledTimes(1);
    fail = false;
    await publisher.publish();
    expect(writes.at(-1)!.configurations.map((c) => c.id)).toEqual(["ok"]);
  });
});

describe("isSourceChange", () => {
  it("is true only for the stored configuration keys in local storage", () => {
    expect(isSourceChange({ configurations: {} }, "local")).toBe(true);
    expect(isSourceChange({ labeler_rules: {} }, "local")).toBe(true);
    expect(isSourceChange({ [VALIDATED_COPY_KEY]: {} }, "local")).toBe(false);
    expect(isSourceChange({ other: {} }, "local")).toBe(false);
    expect(isSourceChange({ configurations: {} }, "session")).toBe(false);
  });
});

describe("startValidatedCopyPublisher", () => {
  it("publishes at start, after a source change and on request, and never for its own write", async () => {
    let runs = 0;
    startValidatedCopyPublisher({
      publish: async () => {
        runs++;
        return true;
      },
    });
    await flush();
    expect(runs).toBe(1); // at start

    changeListeners[0]({ configurations: { newValue: [] } }, "local");
    expect(runs).toBe(2);
    changeListeners[0]({ [VALIDATED_COPY_KEY]: { newValue: {} } }, "local");
    expect(runs).toBe(2);

    let response: unknown;
    const keepOpen = messageListeners[0]({ type: PUBLISH_CONFIGURATIONS_MESSAGE }, {}, (r) => (response = r));
    expect(keepOpen).toBe(true);
    await flush();
    expect(runs).toBe(3);
    expect(response).toEqual({ ok: true });
  });

  it("leaves other runtime messages to other listeners", () => {
    startValidatedCopyPublisher({ publish: async () => true });
    expect(messageListeners[0]({ type: "labeler/tab-context-request" }, {}, () => {})).toBeUndefined();
    expect(messageListeners[0](null, {}, () => {})).toBeUndefined();
  });
});

describe("review findings (regression tests)", () => {
  it("finding 1: an unchanged copy is not written again when storage returns the keys sorted (as Chrome does)", async () => {
    const cfg = { id: "a", name: "A" } as Configuration;
    let stored: unknown;
    const writes: ValidatedCopy[] = [];
    const sortKeys = (v: unknown): unknown =>
      Array.isArray(v)
        ? v.map(sortKeys)
        : v && typeof v === "object"
          ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys((v as Record<string, unknown>)[k])]))
          : v;
    const publisher = createValidatedCopyPublisher({
      readConfigurations: async () => [{ ...cfg }],
      readStored: async () => sortKeys(stored), // Chrome gives back object keys in sorted order
      write: async (copy) => {
        writes.push(copy);
        stored = structuredClone(copy);
      },
    });
    await publisher.publish();
    await publisher.publish();
    expect(writes).toHaveLength(1);
  });

  it("finding 2: a failed storage read keeps the last good copy (does not publish an empty one)", async () => {
    store.configurations = [{ id: "a", name: "A" }];
    const publisher = createValidatedCopyPublisher();
    await publisher.publish();
    expect((store[VALIDATED_COPY_KEY] as ValidatedCopy).configurations.map((c) => c.id)).toEqual(["a"]);

    const local = (g.chrome as { storage: { local: { get: unknown } } }).storage.local;
    const realGet = local.get;
    local.get = async (keys: string | string[]) => {
      if ((Array.isArray(keys) ? keys : [keys]).includes("configurations")) throw new Error("IO error");
      return (realGet as (k: string | string[]) => Promise<unknown>)(keys);
    };
    await publisher.publish();
    expect((store[VALIDATED_COPY_KEY] as ValidatedCopy).configurations.map((c) => c.id)).toEqual(["a"]);
  });
});
