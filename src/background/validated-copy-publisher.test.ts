import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import {
  createValidatedCopyPublisher,
  isSourceChange,
  startValidatedCopyPublisher,
  type PublisherDeps,
} from "./validated-copy-publisher";
import {
  PUBLISH_CONFIGURATIONS_MESSAGE,
  VALIDATED_COPY_KEY,
  VALIDATED_COPY_VERSION,
  type ValidatedCopy,
} from "../services/validated-copy";
import type { Configuration } from "../schema/configuration";
import { LIBRARY_KEY, SCHEMA_VERSION } from "../schema/values";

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

const sampleConfig = (id: string, extra: Partial<Configuration> = {}): Configuration => ({
  id,
  name: id.toUpperCase(),
  triggers: [{ type: "host", pattern: `${id}.test` }],
  ...extra,
});

describe("publisher with the real v1 schemas", () => {
  it("writes Layer 1 validated v1 configurations with version 2 and skips invalid items without mutating source", async () => {
    store[LIBRARY_KEY] = {
      schemaVersion: SCHEMA_VERSION,
      configurations: [
        sampleConfig("a"),
        { id: "bad-unknown", name: "Bad", triggers: [{ type: "host", pattern: "x.test" }], unknownKey: "rejected" },
        { id: "no-name", triggers: [{ type: "host", pattern: "x.test" }] },
        sampleConfig("b", { enabled: false, actions: [{ type: "banner", text: "B" }] }),
      ],
    };
    await createValidatedCopyPublisher().publish();

    const copy = store[VALIDATED_COPY_KEY] as ValidatedCopy;
    expect(copy.version).toBe(VALIDATED_COPY_VERSION);
    expect(copy.version).toBe(2);
    expect(copy.configurations.map((c) => c.id)).toEqual(["a", "b"]);
    expect(copy.configurations[0]).toEqual({
      id: "a",
      name: "A",
      triggers: [{ type: "host", pattern: "a.test" }],
    });
    expect("enabled" in copy.configurations[0]).toBe(false);
    expect(copy.configurations[1].enabled).toBe(false);
    // The source is never changed.
    expect(((store[LIBRARY_KEY] as { configurations: unknown[] }).configurations)).toHaveLength(4);
  });

  it("writes an empty copy when nothing is stored", async () => {
    await createValidatedCopyPublisher().publish();
    expect(store[VALIDATED_COPY_KEY]).toEqual({ version: VALIDATED_COPY_VERSION, configurations: [] });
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
  const cfg = (id: string) => sampleConfig(id);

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
    expect(reads()).toBe(2);
    expect(writes.at(-1)!.configurations.map((c) => c.id)).toEqual(["v3"]);
  });

  it("every caller's promise resolves only after a run that started after its call", async () => {
    let current = [cfg("v1")];
    const { deps, writes, reads } = fakeDeps(() => current);
    const publisher = createValidatedCopyPublisher(deps);
    void publisher.publish();
    current = [cfg("v2")];
    await publisher.publish();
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
  it("is true only for the library key in local storage", () => {
    expect(isSourceChange({ [LIBRARY_KEY]: {} }, "local")).toBe(true);
    expect(isSourceChange({ configurations: {} }, "local")).toBe(false);
    expect(isSourceChange({ labeler_rules: {} }, "local")).toBe(false);
    expect(isSourceChange({ [VALIDATED_COPY_KEY]: {} }, "local")).toBe(false);
    expect(isSourceChange({ other: {} }, "local")).toBe(false);
    expect(isSourceChange({ [LIBRARY_KEY]: {} }, "session")).toBe(false);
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
    expect(runs).toBe(1);

    changeListeners[0]({ [LIBRARY_KEY]: { newValue: { schemaVersion: 1, configurations: [] } } }, "local");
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
    const cfg = sampleConfig("a");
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
      readStored: async () => sortKeys(stored),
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
    store[LIBRARY_KEY] = { schemaVersion: SCHEMA_VERSION, configurations: [sampleConfig("a")] };
    const publisher = createValidatedCopyPublisher();
    await publisher.publish();
    expect((store[VALIDATED_COPY_KEY] as ValidatedCopy).configurations.map((c) => c.id)).toEqual(["a"]);

    const local = (g.chrome as { storage: { local: { get: unknown } } }).storage.local;
    const realGet = local.get;
    local.get = async (keys: string | string[]) => {
      if ((Array.isArray(keys) ? keys : [keys]).includes(LIBRARY_KEY)) throw new Error("IO error");
      return (realGet as (k: string | string[]) => Promise<unknown>)(keys);
    };
    await publisher.publish();
    expect((store[VALIDATED_COPY_KEY] as ValidatedCopy).configurations.map((c) => c.id)).toEqual(["a"]);
  });
});
