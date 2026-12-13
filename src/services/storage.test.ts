import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import {
  addConfiguration,
  appendSharedConfiguration,
  cloneConfiguration,
  deleteConfiguration,
  getConfigurations,
  getLibraryState,
  getStoredItemCount,
  LIBRARY_KEY,
  LibraryVersionError,
  orderByIds,
  readConfigurationsOrThrow,
  reorderConfigurations,
  replaceConfigurations,
  saveConfigurations,
  StoredItemsChangedError,
  updateConfiguration,
} from "./storage";
import type { Configuration } from "../schema/configuration";
import { SCHEMA_VERSION } from "../schema/values";

// Mock localStorage for test environment
const mockStorage: Record<string, string> = {};
globalThis.localStorage = {
  getItem: (key: string) => mockStorage[key] || null,
  setItem: (key: string, value: string) => {
    mockStorage[key] = value;
  },
  removeItem: (key: string) => {
    delete mockStorage[key];
  },
  clear: () => {
    Object.keys(mockStorage).forEach((k) => delete mockStorage[k]);
  },
  key: (index: number) => Object.keys(mockStorage)[index] || null,
  length: 0,
};

const makeConfig = (id: string, name = id, extra: Partial<Configuration> = {}): Configuration => ({
  id,
  name,
  enabled: true,
  triggers: [{ type: "host", pattern: `${id}.example.com` }],
  actions: [{ type: "banner", text: name }],
  ...extra,
});

const seedLibrary = (items: unknown[]) => {
  localStorage.setItem(LIBRARY_KEY, JSON.stringify({ schemaVersion: SCHEMA_VERSION, configurations: items }));
};

const readLibrary = () => JSON.parse(localStorage.getItem(LIBRARY_KEY)!) as { schemaVersion: number; configurations: any[] };

describe("Storage Service (single library key)", () => {
  const sampleConfig = makeConfig("test-id-1", "Staging Cluster");

  beforeEach(() => {
    localStorage.clear();
  });

  it("returns empty array when storage is empty", async () => {
    expect(await getConfigurations()).toEqual([]);
  });

  it("saves and retrieves configurations under the versioned library key", async () => {
    await saveConfigurations([sampleConfig]);
    const raw = readLibrary();
    expect(raw.schemaVersion).toBe(1);
    expect(raw.configurations).toEqual([sampleConfig]);
    expect(localStorage.getItem("configurations")).toBeNull();
    expect(localStorage.getItem("labeler_rules")).toBeNull();

    const loaded = await getConfigurations();
    expect(loaded).toEqual([sampleConfig]);
  });

  it("adds and deletes a configuration", async () => {
    await addConfiguration(sampleConfig);
    expect((await getConfigurations()).map((c) => c.id)).toEqual(["test-id-1"]);

    await deleteConfiguration("test-id-1");
    expect(await getConfigurations()).toEqual([]);
  });

  it("updates an existing configuration", async () => {
    await saveConfigurations([sampleConfig]);
    await updateConfiguration("test-id-1", { name: "Renamed Staging Cluster", enabled: false });
    const all = await getConfigurations();
    expect(all).toHaveLength(1);
    expect(all[0].name).toBe("Renamed Staging Cluster");
    expect(all[0].enabled).toBe(false);
  });

  it("clones an existing configuration with a new ID and (copy) name", async () => {
    await saveConfigurations([sampleConfig]);
    const cloned = await cloneConfiguration("test-id-1");
    expect(cloned).not.toBeNull();
    expect(cloned?.name).toBe("Staging Cluster (copy)");
    expect(cloned?.id).not.toBe("test-id-1");

    const all = await getConfigurations();
    expect(all).toHaveLength(2);
  });
});

describe("reorderConfigurations", () => {
  const stored = [
    makeConfig("config-prod-console", "Prod Console Guard"),
    makeConfig("config-all-prod", "All Prod", { triggers: [{ type: "host", pattern: "prod.example.com", includeSubdomains: true }] }),
    makeConfig("config-staging", "Staging", { enabled: false }),
  ];

  beforeEach(() => {
    localStorage.clear();
    seedLibrary(stored);
  });

  it("saves the new order to the library key without adding an order field", async () => {
    await reorderConfigurations(["config-all-prod", "config-prod-console", "config-staging"]);
    const saved = readLibrary();
    expect(saved.schemaVersion).toBe(1);
    expect(saved.configurations.map((c) => c.id)).toEqual([
      "config-all-prod",
      "config-prod-console",
      "config-staging",
    ]);
    expect(saved.configurations[0]).toEqual(stored[1]);
    expect(saved.configurations[2]).toEqual(stored[2]);
  });

  it("keeps stored configurations that are not in the given order, after the ordered ones", async () => {
    await reorderConfigurations(["config-staging", "config-prod-console"]);
    const saved = readLibrary();
    expect(saved.configurations.map((c) => c.id)).toEqual([
      "config-staging",
      "config-prod-console",
      "config-all-prod",
    ]);
  });
});

describe("orderByIds", () => {
  it("puts listed ids first in the given order and keeps the others after them in stored order", () => {
    const configs = ["a", "b", "c", "d"].map((id) => ({ id }));
    expect(orderByIds(configs, ["c", "a"]).map((c) => c.id)).toEqual(["c", "a", "b", "d"]);
  });
});

describe("Storage validation (resilient per-item Layer 1 loading)", () => {
  const validConfig = makeConfig("valid-1", "Valid Config");
  const badTriggers = { id: "bad-triggers", name: "Bad Triggers", triggers: "not-an-array" };
  const badAction = {
    id: "bad-action",
    name: "Bad Action",
    triggers: [{ type: "host", pattern: "bad.example.com" }],
    actions: [{ type: "explode", text: "BOOM" }],
  };

  let warnings: unknown[][] = [];
  const originalWarn = console.warn;

  beforeEach(() => {
    localStorage.clear();
    warnings = [];
    console.warn = (...args: unknown[]) => {
      warnings.push(args);
    };
  });

  afterEach(() => {
    console.warn = originalWarn;
  });

  it("getConfigurations excludes invalid items, keeps valid ones and logs a warning", async () => {
    seedLibrary([badTriggers, validConfig, badAction]);

    const configs = await getConfigurations();
    expect(configs.map((c) => c.id)).toEqual(["valid-1"]);
    const warned = JSON.stringify(warnings.map((w) => w.map(String)));
    expect(warned).toContain("bad-triggers");
    expect(warned).toContain("bad-action");
  });

  it("does not overwrite stored invalid items on read", async () => {
    seedLibrary([badTriggers, validConfig]);
    const before = localStorage.getItem(LIBRARY_KEY);

    await getConfigurations();
    expect(localStorage.getItem(LIBRARY_KEY)).toBe(before);
  });

  it("keeps stored invalid items untouched when another configuration is added", async () => {
    seedLibrary([badTriggers, validConfig]);

    await addConfiguration(makeConfig("valid-2", "Second"));

    const raw = readLibrary().configurations;
    expect(raw.map((c) => c.id)).toEqual(["bad-triggers", "valid-1", "valid-2"]);
    expect(raw[0]).toEqual(badTriggers);
    expect((await getConfigurations()).map((c) => c.id)).toEqual(["valid-1", "valid-2"]);
  });

  it("skips Layer 2 semantic checks on load so stored configs are never silently dropped", async () => {
    const withUndeclaredTemplate = makeConfig("semantic-only", "Semantic Only", {
      actions: [{ type: "banner", text: "{{$UNDECLARED}}" }],
    });
    seedLibrary([withUndeclaredTemplate]);

    const configs = await getConfigurations();
    expect(configs.map((c) => c.id)).toEqual(["semantic-only"]);
  });

  it("returns empty array and warns when library has schemaVersion > 1", async () => {
    localStorage.setItem(LIBRARY_KEY, JSON.stringify({ schemaVersion: 2, configurations: [validConfig] }));
    expect(await getConfigurations()).toEqual([]);
    expect(JSON.stringify(warnings)).toContain("newer Labeler");
  });

  it("Bug 2: refuses read-modify-write and preserves newer/damaged library envelope, and reports non-zero stored item count", async () => {
    const v2Payload = JSON.stringify({ schemaVersion: 2, configurations: [validConfig] });
    localStorage.setItem(LIBRARY_KEY, v2Payload);

    expect(await getStoredItemCount()).toBe(1);

    const err = await addConfiguration(makeConfig("valid-2", "Second")).catch((e) => e);
    expect(err).toBeInstanceOf(LibraryVersionError);
    expect(localStorage.getItem(LIBRARY_KEY)).toBe(v2Payload);

    const delErr = await deleteConfiguration("valid-1").catch((e) => e);
    expect(delErr).toBeInstanceOf(LibraryVersionError);
    expect(localStorage.getItem(LIBRARY_KEY)).toBe(v2Payload);

    const updErr = await updateConfiguration("valid-1", { name: "Changed" }).catch((e) => e);
    expect(updErr).toBeInstanceOf(LibraryVersionError);
    expect(localStorage.getItem(LIBRARY_KEY)).toBe(v2Payload);

    const reordErr = await reorderConfigurations(["valid-1"]).catch((e) => e);
    expect(reordErr).toBeInstanceOf(LibraryVersionError);
    expect(localStorage.getItem(LIBRARY_KEY)).toBe(v2Payload);

    const appendErr = await appendSharedConfiguration(makeConfig("shared", "Shared"), true).catch((e) => e);
    expect(appendErr).toBeInstanceOf(LibraryVersionError);
    expect(localStorage.getItem(LIBRARY_KEY)).toBe(v2Payload);

    const cloneErr = await cloneConfiguration("valid-1").catch((e) => e);
    expect(cloneErr).toBeInstanceOf(LibraryVersionError);
    expect(localStorage.getItem(LIBRARY_KEY)).toBe(v2Payload);

    // Explicit import overwrite after confirmation (matching count 1) succeeds cleanly
    await replaceConfigurations([makeConfig("imported", "Imported")], 1);
    expect((await getConfigurations()).map((c) => c.id)).toEqual(["imported"]);

    // Damaged v1 envelope (non-array configurations) also refuses writes and reports 1 for confirmation
    const damagedPayload = JSON.stringify({ schemaVersion: 1, configurations: "corrupt" });
    localStorage.setItem(LIBRARY_KEY, damagedPayload);
    expect(await getStoredItemCount()).toBe(1);
    const dmgErr = await addConfiguration(makeConfig("valid-3", "Third")).catch((e) => e);
    expect(dmgErr).toBeInstanceOf(LibraryVersionError);
    expect(localStorage.getItem(LIBRARY_KEY)).toBe(damagedPayload);
  });

  it("getLibraryState reports version/envelope errors for newer or damaged libraries and clears once valid", async () => {
    const v2Payload = JSON.stringify({ schemaVersion: 2, configurations: [makeConfig("v2", "V2")] });
    localStorage.setItem(LIBRARY_KEY, v2Payload);
    const v2State = await getLibraryState();
    expect(v2State.configs).toEqual([]);
    expect(v2State.error).toContain("newer Labeler");

    const extraKeyPayload = JSON.stringify({
      schemaVersion: 1,
      configurations: [makeConfig("extra", "Extra")],
      extra: true,
    });
    localStorage.setItem(LIBRARY_KEY, extraKeyPayload);
    const extraState = await getLibraryState();
    expect(extraState.configs).toEqual([]);
    expect(extraState.error).toBeTruthy();

    seedLibrary([makeConfig("ok", "OK")]);
    const okState = await getLibraryState();
    expect(okState.configs.map((c) => c.id)).toEqual(["ok"]);
    expect(okState.error).toBeNull();
  });

  it("refuses writes instead of erasing the library when storage read fails (transient chrome error or corrupt localStorage)", async () => {
    const corrupt = "{ not valid json";
    localStorage.setItem(LIBRARY_KEY, corrupt);
    await expect(addConfiguration(makeConfig("new-1", "New"))).rejects.toThrow();
    expect(localStorage.getItem(LIBRARY_KEY)).toBe(corrupt);

    const origChrome = (globalThis as unknown as { chrome?: unknown }).chrome;
    let setCalled = false;
    try {
      (globalThis as unknown as { chrome: unknown }).chrome = {
        runtime: { id: "test-ext-id" },
        storage: {
          local: {
            get: () => Promise.reject(new Error("Transient storage I/O error")),
            set: () => {
              setCalled = true;
              return Promise.resolve();
            },
          },
        },
      };
      await expect(addConfiguration(makeConfig("new-2", "New 2"))).rejects.toThrow(/Transient storage I\/O error/);
      expect(setCalled).toBe(false);
    } finally {
      if (origChrome === undefined) {
        delete (globalThis as unknown as { chrome?: unknown }).chrome;
      } else {
        (globalThis as unknown as { chrome: unknown }).chrome = origChrome;
      }
    }
  });

  it("readConfigurationsOrThrow throws LibraryVersionError on newer/damaged envelopes so publisher keeps last good copy", async () => {
    localStorage.setItem(LIBRARY_KEY, JSON.stringify({ schemaVersion: 2, configurations: [validConfig] }));
    await expect(readConfigurationsOrThrow()).rejects.toBeInstanceOf(LibraryVersionError);
  });
});

describe("appendSharedConfiguration (paste one configuration)", () => {
  const stored = [makeConfig("a", "A"), { name: "invalid, no id" }, makeConfig("b", "B")];

  beforeEach(() => {
    localStorage.clear();
  });

  it("adds at the end with a new id and chosen enabled flag while preserving every other item", async () => {
    seedLibrary(stored);
    const { configuration, position } = await appendSharedConfiguration(makeConfig("a", "Shared"), false);
    expect(position).toBe(4);
    expect(configuration.id).toMatch(/^config-\d+-[a-z0-9]+$/);
    expect(configuration.name).toBe("Shared");
    expect(configuration.enabled).toBe(false);

    const items = readLibrary().configurations;
    expect(items).toHaveLength(4);
    expect(items[1]).toEqual({ name: "invalid, no id" });
    expect(items[0].name).toBe("A");
    expect(items[3]).toEqual(configuration);
  });

  it("never replaces a stored configuration with the same id", async () => {
    seedLibrary([makeConfig("a", "A")]);
    await appendSharedConfiguration(makeConfig("a", "A again"), true);
    const all = await getConfigurations();
    expect(all.map((c) => c.name)).toEqual(["A", "A again"]);
    expect(all[0].id).toBe("a");
    expect(all[1].id).not.toBe("a");
  });
});

describe("replaceConfigurations (import overwrite)", () => {
  const stored = [makeConfig("a", "A"), { name: "invalid, no id" }, makeConfig("b", "B")];

  beforeEach(() => {
    localStorage.clear();
  });

  it("counts raw stored items, invalid ones included", async () => {
    expect(await getStoredItemCount()).toBe(0);
    seedLibrary(stored);
    expect(await getStoredItemCount()).toBe(3);
  });

  it("replaces every item, invalid ones included, under the library key", async () => {
    seedLibrary(stored);
    await replaceConfigurations([makeConfig("new", "New")], 3);
    expect(readLibrary().configurations.map((c) => c.id)).toEqual(["new"]);
  });

  it("writes an empty list", async () => {
    seedLibrary(stored);
    await replaceConfigurations([], 3);
    expect(await getStoredItemCount()).toBe(0);
  });

  it("refuses the write when the stored count is not the expected one", async () => {
    seedLibrary(stored);
    const error = await replaceConfigurations([makeConfig("new", "New")], 2).catch((e) => e);
    expect(error).toBeInstanceOf(StoredItemsChangedError);
    expect(error.actualCount).toBe(3);
    expect(error.expectedCount).toBe(2);
    expect(await getStoredItemCount()).toBe(3);
  });

  it("refuses an import into storage that is no longer empty", async () => {
    await addConfiguration(makeConfig("late", "Late"));
    await expect(replaceConfigurations([makeConfig("new", "New")], 0)).rejects.toBeInstanceOf(
      StoredItemsChangedError
    );
    expect((await getConfigurations()).map((c) => c.id)).toEqual(["late"]);
  });

  it("writes without a check when no count is given", async () => {
    seedLibrary(stored);
    await replaceConfigurations([makeConfig("new", "New")]);
    expect((await getConfigurations()).map((c) => c.id)).toEqual(["new"]);
  });
});

describe("Extension context invalidation handling", () => {
  it("returns empty array and does not log warning when chrome.storage throws context invalidated", async () => {
    const origChrome = (globalThis as unknown as { chrome?: unknown }).chrome;
    const warnCalls: string[] = [];
    const origWarn = console.warn;
    console.warn = (...args: unknown[]) => {
      warnCalls.push(args.join(" "));
    };

    try {
      (globalThis as unknown as { chrome: unknown }).chrome = {
        runtime: { id: "test-id" },
        storage: {
          local: {
            get: async () => {
              throw new Error("Extension context invalidated.");
            },
          },
        },
      };

      expect(await getConfigurations()).toEqual([]);
      expect(warnCalls.length).toBe(0);

      expect(await getStoredItemCount()).toBe(0);
      expect(warnCalls.length).toBe(0);
    } finally {
      console.warn = origWarn;
      if (origChrome === undefined) {
        delete (globalThis as unknown as { chrome?: unknown }).chrome;
      } else {
        (globalThis as unknown as { chrome: unknown }).chrome = origChrome;
      }
    }
  });

  it("returns empty array when chrome.runtime.id is undefined", async () => {
    const origChrome = (globalThis as unknown as { chrome?: unknown }).chrome;
    const warnCalls: string[] = [];
    const origWarn = console.warn;
    console.warn = (...args: unknown[]) => {
      warnCalls.push(args.join(" "));
    };

    try {
      (globalThis as unknown as { chrome: unknown }).chrome = {
        runtime: { id: undefined },
        storage: {
          local: {
            get: async () => {
              throw new Error("Should not be called");
            },
          },
        },
      };

      expect(await getConfigurations()).toEqual([]);
      expect(warnCalls.length).toBe(0);
    } finally {
      console.warn = origWarn;
      if (origChrome === undefined) {
        delete (globalThis as unknown as { chrome?: unknown }).chrome;
      } else {
        (globalThis as unknown as { chrome: unknown }).chrome = origChrome;
      }
    }
  });
});
