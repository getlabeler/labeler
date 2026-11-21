import { describe, it, expect, beforeEach } from "bun:test";
import {
  getLabels,
  saveLabels,
  addLabel,
  deleteLabel,
  exportConfig,
  importConfig,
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
});
