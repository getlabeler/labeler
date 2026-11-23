import { describe, it, expect, beforeEach } from "bun:test";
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
