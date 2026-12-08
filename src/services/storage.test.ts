import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import {
  getLabels,
  saveLabels,
  addLabel,
  deleteLabel,
  updateConfiguration,
  cloneConfiguration,
  exportConfig,
  importConfig,
  reorderConfigurations,
  orderByIds,
  getConfigurations,
  addConfiguration,
  getStoredItemCount,
  replaceConfigurations,
  StoredItemsChangedError,
  appendSharedConfiguration,
} from "./storage";
import type { Label } from "../schema/labeler-rules";

// Mock localStorage for test environment
const mockStorage: Record<string, string> = {};
globalThis.localStorage = {
  getItem: (key: string) => mockStorage[key] || null,
  setItem: (key: string, value: string) => { mockStorage[key] = value; },
  removeItem: (key: string) => { delete mockStorage[key]; },
  clear: () => { Object.keys(mockStorage).forEach((k) => delete mockStorage[k]); },
  key: (index: number) => Object.keys(mockStorage)[index] || null,
  length: 0,
};

describe("Storage Service", () => {
  const sampleLabel: Label = {
    id: "test-id-1",
    name: "Staging Cluster",
    isActive: true,
    rules: [
      {
        dataSource: "hostname",
        accessor: "",
        operator: "=",
        value: "staging.example.com",
      },
    ],
    uiLabels: {
      banners: [
        {
          type: "top_banner",
          color: "#ff9800",
          opacity: 0.9,
          content: { type: "static", text: "STAGING" },
          bannerSize: "medium",
          textSize: "14px",
          textFont: "sans-serif",
        },
      ],
    },
  };

  beforeEach(() => {
    localStorage.clear();
  });

  it("returns empty array when storage is empty", async () => {
    const labels = await getLabels();
    expect(labels).toEqual([]);
  });

  it("saves and retrieves labels", async () => {
    await saveLabels([sampleLabel]);
    const labels = await getLabels();
    expect(labels.length).toBe(1);
    expect(labels[0].name).toBe("Staging Cluster");
  });

  it("adds a label and deletes a label", async () => {
    await addLabel(sampleLabel);
    let labels = await getLabels();
    expect(labels.length).toBe(1);

    await deleteLabel("test-id-1");
    labels = await getLabels();
    expect(labels.length).toBe(0);
  });

  it("exports configuration as valid JSON", async () => {
    await saveLabels([sampleLabel]);
    const exported = await exportConfig();
    const parsed = JSON.parse(exported);
    expect(parsed.labels.length).toBe(1);
    expect(parsed.labels[0].name).toBe("Staging Cluster");
  });

  it("imports configuration and merges cleanly", async () => {
    await saveLabels([sampleLabel]);
    const importPayload = JSON.stringify({
      labels: [
        {
          ...sampleLabel,
          id: "test-id-2",
          name: "Prod Cluster",
        },
      ],
    });

    const result = await importConfig(importPayload, "merge");
    expect(result.success).toBe(true);
    expect(result.count).toBe(1);

    const all = await getLabels();
    expect(all.length).toBe(2);
  });

  it("updates an existing configuration", async () => {
    await saveLabels([sampleLabel]);
    await updateConfiguration("test-id-1", { name: "Renamed Staging Cluster", isActive: false });
    const all = await getLabels();
    expect(all.length).toBe(1);
    expect(all[0].name).toBe("Renamed Staging Cluster");
    expect(all[0].isActive).toBe(false);
  });

  it("clones an existing configuration with a new ID and (copy) name", async () => {
    await saveLabels([sampleLabel]);
    const cloned = await cloneConfiguration("test-id-1");
    expect(cloned).not.toBeNull();
    expect(cloned?.name).toBe("Staging Cluster (copy)");
    expect(cloned?.id).not.toBe("test-id-1");

    const all = await getLabels();
    expect(all.length).toBe(2);
  });
});

describe("reorderConfigurations", () => {
  const stored = [
    { id: "config-prod-console", name: "Prod Console Guard", isActive: true, triggers: [{ type: "domain", pattern: "app.prod.example.com", matchType: "exact" }], extractions: [], transformations: [], actions: [] },
    { id: "config-all-prod", name: "All Prod", isActive: true, triggers: [{ type: "domain", pattern: "prod.example.com", matchType: "subdomain" }], extractions: [], transformations: [], actions: [] },
    { id: "config-staging", name: "Staging", isActive: false, triggers: [{ type: "domain", pattern: "app.staging.example.com", matchType: "exact" }], extractions: [], transformations: [], actions: [] },
  ];

  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem("configurations", JSON.stringify(stored));
    localStorage.setItem("labeler_rules", JSON.stringify(stored));
  });

  it("saves the new order to both keys without adding an order field", async () => {
    await reorderConfigurations(["config-all-prod", "config-prod-console", "config-staging"]);
    for (const key of ["configurations", "labeler_rules"]) {
      const saved = JSON.parse(localStorage.getItem(key)!);
      expect(saved.map((c: { id: string }) => c.id)).toEqual(["config-all-prod", "config-prod-console", "config-staging"]);
      expect(saved[0]).toEqual(stored[1]);
      expect(saved[2]).toEqual(stored[2]);
    }
  });

  it("keeps stored configurations that are not in the given order, after the ordered ones", async () => {
    await reorderConfigurations(["config-staging", "config-prod-console"]);
    const saved = JSON.parse(localStorage.getItem("configurations")!);
    expect(saved.map((c: { id: string }) => c.id)).toEqual(["config-staging", "config-prod-console", "config-all-prod"]);
  });
});

describe("orderByIds", () => {
  it("puts listed ids first in the given order and keeps the others after them in stored order", () => {
    const configs = ["a", "b", "c", "d"].map((id) => ({ id }));
    expect(orderByIds(configs, ["c", "a"]).map((c) => c.id)).toEqual(["c", "a", "b", "d"]);
  });
});

describe("Storage validation (invalid configurations)", () => {
  const validConfig = {
    id: "valid-1",
    name: "Valid Config",
    isActive: true,
    triggers: [{ type: "domain", pattern: "valid.example.com" }],
    actions: [{ type: "banner", text: "VALID" }],
  };
  const badTriggers = { id: "bad-triggers", name: "Bad Triggers", triggers: "not-an-array" };
  const badAction = {
    id: "bad-action",
    name: "Bad Action",
    triggers: [{ type: "domain", pattern: "bad.example.com" }],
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
    localStorage.setItem("configurations", JSON.stringify([badTriggers, validConfig, badAction]));

    const configs = await getConfigurations();
    expect(configs.map((c) => c.id)).toEqual(["valid-1"]);
    const warned = JSON.stringify(warnings.map((w) => w.map(String)));
    expect(warned).toContain("bad-triggers");
    expect(warned).toContain("bad-action");
  });

  it("does not overwrite stored invalid items on read", async () => {
    const stored = JSON.stringify([badTriggers, validConfig]);
    localStorage.setItem("configurations", stored);

    await getConfigurations();
    expect(localStorage.getItem("configurations")).toBe(stored);
  });

  it("keeps stored invalid items untouched when another configuration is added", async () => {
    localStorage.setItem("configurations", JSON.stringify([badTriggers, validConfig]));

    await addConfiguration({
      ...validConfig,
      id: "valid-2",
      name: "Second",
      extractions: [],
      transformations: [],
      actions: [{ type: "banner", text: "SECOND" }],
      triggers: [{ type: "domain", pattern: "second.example.com" }],
    });

    const raw = JSON.parse(localStorage.getItem("configurations") || "[]");
    expect(raw.map((c: { id: string }) => c.id)).toEqual(["bad-triggers", "valid-1", "valid-2"]);
    expect(raw[0]).toEqual(badTriggers);
    expect((await getConfigurations()).map((c) => c.id)).toEqual(["valid-1", "valid-2"]);
  });

  it("importConfig rejects invalid items, reports them and imports the valid ones", async () => {
    const result = await importConfig(
      JSON.stringify({ configurations: [badTriggers, validConfig, badAction] }),
      "merge"
    );

    expect(result.success).toBe(true);
    expect(result.count).toBe(1);
    expect(result.rejected?.map((r) => [r.index, r.id])).toEqual([
      [0, "bad-triggers"],
      [2, "bad-action"],
    ]);
    expect(result.rejected?.[0].error).toContain("triggers");
    expect(result.rejected?.[1].error).toContain("actions");

    const configs = await getConfigurations();
    expect(configs.map((c) => c.id)).toEqual(["valid-1"]);
    const raw = JSON.parse(localStorage.getItem("configurations") || "[]");
    expect(raw.map((c: { id: string }) => c.id)).toEqual(["valid-1"]);
  });

  it("importConfig rejects a non-object item and an item without id", async () => {
    const result = await importConfig(
      JSON.stringify({ configurations: ["nope", { name: "No id", triggers: [] }, validConfig] }),
      "merge"
    );
    expect(result.success).toBe(true);
    expect(result.count).toBe(1);
    expect(result.rejected?.map((r) => r.index)).toEqual([0, 1]);
    expect(result.rejected?.[0].id).toBeUndefined();
  });

  it("importConfig with only invalid items does not change existing storage (replace)", async () => {
    const existing = JSON.stringify([validConfig]);
    localStorage.setItem("configurations", existing);

    const result = await importConfig(JSON.stringify({ configurations: [badTriggers] }), "replace");

    expect(result.success).toBe(false);
    expect(result.count).toBe(0);
    expect(result.rejected?.length).toBe(1);
    expect(localStorage.getItem("configurations")).toBe(existing);
  });

  it("importConfig with corrupted JSON fails and leaves storage unchanged", async () => {
    const existing = JSON.stringify([validConfig]);
    localStorage.setItem("configurations", existing);

    const result = await importConfig('{"configurations": [unclosed', "replace");

    expect(result.success).toBe(false);
    expect(result.error).toBeDefined();
    expect(localStorage.getItem("configurations")).toBe(existing);
  });
});

describe("Storage validation (legacy and existing shapes still load)", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("loads shapes used by e2e seeds (enabled, trigger match, badge/tab/border aliases, unknown keys)", async () => {
    const seeds = [
      {
        id: "first-banner-only",
        name: "First: banner only",
        enabled: true,
        triggers: [{ type: "domain", match: "app.labeler.test" }],
        actions: [{ type: "banner", position: "top", text: "FIRST MATCH", color: "#10b981" }],
      },
      {
        id: "tab-no-group",
        name: "Tab action without grouping",
        enabled: true,
        triggers: [{ type: "regex", match: "^http:\\/\\/spa\\.labeler\\.test:4300\\/org\\/([a-z]+)$" }],
        actions: [{ type: "tab", text: "[STAGING]", mode: "prefix", color: "#ef4444", groupTab: false }],
      },
      {
        id: "test-query-extract",
        name: "Query Param Extractor Test",
        enabled: true,
        triggers: [{ type: "domain", match: "app.labeler.test" }],
        extractors: [{ type: "url_query", key: "env", variable: "environment" }],
        actions: [{ type: "badge", position: "top-right", text: "ENV: {{environment}}" }],
      },
      {
        id: "legacy-content",
        name: "Legacy content and border",
        triggers: [{ type: "wildcard", pattern: "*.labeler.test" }],
        actions: [
          { type: "border", color: "#f00", width: "4px" },
          { type: "ribbon", content: "OLD" },
          { type: "tab_title", mode: "suffix", content: " [old]" },
          { type: "corner_badge", corner: "top-left", content: "X" },
        ],
      },
    ];
    localStorage.setItem("configurations", JSON.stringify(seeds));

    const configs = await getConfigurations();
    expect(configs.map((c) => c.id)).toEqual(seeds.map((s) => s.id));
    expect(configs[0].enabled).toBe(true);
    expect(configs[0].triggers[0].match).toBe("app.labeler.test");
  });

  it("loads legacy extraction spellings (subdomain1, SUBDOMAIN_N without index, generic sources)", async () => {
    const config = {
      id: "legacy-extractions",
      name: "Legacy extractions",
      triggers: [{ type: "domain", pattern: "app.labeler.test" }],
      extractions: [
        { type: "domain", sourceVariable: "subdomain1", targetVariable: "SUB" },
        { type: "domain", sourceVariable: "SUBDOMAIN_N", targetVariable: "N" },
        { type: "query_parameter", paramKey: "env", targetVariable: "ENV" },
        { type: "cookie", source: "cookie", targetVariable: "$C" },
      ],
    };
    localStorage.setItem("configurations", JSON.stringify([config]));

    const configs = await getConfigurations();
    expect(configs.length).toBe(1);
    expect(configs[0].extractions.length).toBe(4);
  });

  it("loads a legacy Label stored under labeler_rules with the labels root key", async () => {
    const label = {
      id: "legacy-label",
      name: "",
      rules: [{ dataSource: "hostname", accessor: "", operator: "=", value: "x.test" }],
      uiLabels: {
        banners: [
          {
            type: "top_banner",
            color: "#000",
            opacity: 1,
            content: { type: "static", text: "X" },
            bannerSize: "m",
            textSize: "12px",
            textFont: "sans-serif",
          },
        ],
      },
    };
    localStorage.setItem("labeler_rules", JSON.stringify({ labels: [label] }));

    const configs = await getConfigurations();
    expect(configs.map((c) => c.id)).toEqual(["legacy-label"]);
  });

  it("imports the README example and a legacy labels export", async () => {
    const readmeExample = {
      version: "1.0.0",
      configurations: [
        {
          id: "prod-region-guard",
          name: "Production Region Guard",
          isActive: true,
          triggers: [
            { type: "regex", pattern: "^https:\\/\\/([a-z0-9-]+)\\.company\\.io\\/.*" },
            { type: "domain", pattern: "internal-preview.company.io" },
          ],
          extractions: [
            {
              targetVariable: "$REGION",
              source: "url",
              pattern: "^https:\\/\\/([a-z0-9-]+)\\.company\\.io\\/.*",
              captureIndex: 1,
              defaultValue: "global",
            },
          ],
          transformations: [
            {
              id: "t1",
              operation: "lookup",
              sourceVariable: "REGION",
              map: { "eu-west": "EUROPE PRODUCTION" },
              default: "GLOBAL PRODUCTION",
            },
          ],
          actions: [
            { type: "tab_title", mode: "prefix", text: "[PROD - $REGION] " },
            { type: "page_border", width: "4px", color: "#D32F2F" },
            {
              type: "banner",
              position: "top",
              color: "#D32F2F",
              opacity: 1.0,
              content: "CRITICAL: $REGION",
              predicate: "($REGION == 'EUROPE PRODUCTION')",
            },
          ],
        },
      ],
    };
    const readmeResult = await importConfig(JSON.stringify(readmeExample), "replace");
    expect(readmeResult).toEqual({ success: true, count: 1, rejected: [] });

    const legacyExport = JSON.stringify({
      labels: [{ id: "old-1", name: "Old", isActive: false, triggers: [{ type: "domain", match: "old.test" }] }],
    });
    const legacyResult = await importConfig(legacyExport, "merge");
    expect(legacyResult).toEqual({ success: true, count: 1, rejected: [] });
    expect((await getConfigurations()).map((c) => c.id)).toEqual(["prod-region-guard", "old-1"]);
  });

  it("prefers the configurations key over the legacy labels key in one payload", async () => {
    const payload = JSON.stringify({
      configurations: [{ id: "new-shape", name: "New" }],
      labels: [{ id: "old-shape", name: "Old" }],
    });

    localStorage.setItem("configurations", payload);
    expect((await getConfigurations()).map((c) => c.id)).toEqual(["new-shape"]);

    localStorage.clear();
    const result = await importConfig(payload, "replace");
    expect(result.success).toBe(true);
    expect((await getConfigurations()).map((c) => c.id)).toEqual(["new-shape"]);
  });

  it("gives a merged import a new config- id when its id already exists", async () => {
    await addConfiguration({ id: "dup", name: "First" } as never);
    await importConfig(JSON.stringify([{ id: "dup", name: "Second" }]), "merge");
    const ids = (await getConfigurations()).map((c) => c.id);
    expect(ids[0]).toBe("dup");
    expect(ids[1]).toMatch(/^config-\d+-[a-z0-9]+$/);
  });

  describe("appendSharedConfiguration (paste one configuration)", () => {
    const stored = [{ id: "a", name: "A" }, { name: "invalid, no id" }, { id: "b", name: "B" }];

    it("adds at the end with a new id under both keys and keeps every other item", async () => {
      localStorage.setItem("configurations", JSON.stringify(stored));
      const { configuration, position } = await appendSharedConfiguration(
        { id: "a", name: "Shared", isActive: true, triggers: [] } as never,
        false
      );
      expect(position).toBe(4);
      expect(configuration.id).toMatch(/^config-\d+-[a-z0-9]+$/);
      expect(configuration.name).toBe("Shared");
      expect(configuration.isActive).toBe(false);
      for (const key of ["configurations", "labeler_rules"]) {
        const items = JSON.parse(localStorage.getItem(key)!);
        expect(items).toHaveLength(4);
        expect(items[1]).toEqual({ name: "invalid, no id" });
        expect(items[0].name).toBe("A");
        expect(items[3]).toEqual(configuration);
      }
    });

    // Antigravity finding 3: the saved choice must win over a legacy `enabled` value.
    it("removes a legacy enabled value so the chosen isActive applies", async () => {
      const { configuration } = await appendSharedConfiguration({ id: "e", name: "E", enabled: false } as never, true);
      expect(configuration.isActive).toBe(true);
      expect("enabled" in configuration).toBe(false);
    });

    it("never replaces the stored configuration with the same id", async () => {
      localStorage.setItem("configurations", JSON.stringify([{ id: "a", name: "A" }]));
      await appendSharedConfiguration({ id: "a", name: "A again" } as never, true);
      const all = await getConfigurations();
      expect(all.map((c) => c.name)).toEqual(["A", "A again"]);
      expect(all[0].id).toBe("a");
      expect(all[1].id).not.toBe("a");
    });
  });

  describe("replaceConfigurations (import overwrite)", () => {
    const stored = [{ id: "a", name: "A" }, { name: "invalid, no id" }, { id: "b", name: "B" }];

    it("counts raw stored items, invalid ones included", async () => {
      expect(await getStoredItemCount()).toBe(0);
      localStorage.setItem("configurations", JSON.stringify(stored));
      expect(await getStoredItemCount()).toBe(3);
    });

    it("replaces every item, invalid ones included, under both keys", async () => {
      localStorage.setItem("configurations", JSON.stringify(stored));
      await replaceConfigurations([{ id: "new", name: "New" } as never], 3);
      expect(JSON.parse(localStorage.getItem("configurations")!).map((c: { id: string }) => c.id)).toEqual(["new"]);
      expect(JSON.parse(localStorage.getItem("labeler_rules")!).map((c: { id: string }) => c.id)).toEqual(["new"]);
    });

    it("writes an empty list", async () => {
      localStorage.setItem("configurations", JSON.stringify(stored));
      await replaceConfigurations([], 3);
      expect(await getStoredItemCount()).toBe(0);
    });

    it("refuses the write when the stored count is not the expected one", async () => {
      localStorage.setItem("configurations", JSON.stringify(stored));
      const error = await replaceConfigurations([{ id: "new", name: "New" } as never], 2).catch((e) => e);
      expect(error).toBeInstanceOf(StoredItemsChangedError);
      expect(error.actualCount).toBe(3);
      expect(error.expectedCount).toBe(2);
      expect(await getStoredItemCount()).toBe(3);
    });

    it("refuses an import into storage that is no longer empty", async () => {
      await addConfiguration({ id: "late", name: "Late" } as never);
      await expect(replaceConfigurations([{ id: "new", name: "New" } as never], 0)).rejects.toBeInstanceOf(
        StoredItemsChangedError
      );
      expect((await getConfigurations()).map((c) => c.id)).toEqual(["late"]);
    });

    it("writes without a check when no count is given", async () => {
      localStorage.setItem("configurations", JSON.stringify(stored));
      await replaceConfigurations([{ id: "new", name: "New" } as never]);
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

        const configs = await getConfigurations();
        expect(configs).toEqual([]);
        expect(warnCalls.length).toBe(0);

        const count = await getStoredItemCount();
        expect(count).toBe(0);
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

    it("falls back to empty array when chrome.runtime.id is undefined", async () => {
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

        const configs = await getConfigurations();
        // Since chrome storage is unavailable when runtime.id is undefined, it falls back to localStorage
        expect(configs).toEqual([]);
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
});
