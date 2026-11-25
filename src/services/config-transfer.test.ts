import { describe, it, expect } from "bun:test";
import {
  buildConfigurationFile,
  countLabel,
  importSuccessMessage,
  parseConfigurationImport,
  serializeConfigurationFile,
  MAX_IMPORT_SIZE_BYTES,
} from "./config-transfer";
import { configurationFileSchema, CONFIGURATION_FILE_VERSION } from "../schema/configuration-file";
import type { Configuration } from "../schema/configuration";

const config = (id: string, name = id): Configuration => ({
  id,
  name,
  isActive: true,
  triggers: [{ type: "domain", pattern: `${id}.example.com`, matchType: "exact" }],
  extractions: [],
  transformations: [],
  actions: [{ type: "page_border", color: "#FF0000", width: "4px" }],
} as Configuration);

const NOW = new Date("2026-11-24T10:00:00.000Z");

describe("export", () => {
  it("builds the envelope with version, metadata and the configurations in order", () => {
    const file = buildConfigurationFile([config("a"), config("b")], NOW);
    expect(file.version).toBe(CONFIGURATION_FILE_VERSION);
    expect(file.$schema).toContain("config.schema.json");
    expect(file.metadata).toEqual({ name: "Exported Labeler Rules", updatedAt: "2026-11-24T10:00:00.000Z" });
    expect(file.configurations.map((c) => c.id)).toEqual(["a", "b"]);
  });

  it("serializes formatted JSON that matches the file schema and re-imports unchanged", () => {
    const configs = [config("a"), config("b")];
    const text = serializeConfigurationFile(configs, NOW);
    expect(text).toContain('\n  "version": "1.0.0"');
    expect(text.endsWith("\n")).toBe(true);
    expect(configurationFileSchema.safeParse(JSON.parse(text)).success).toBe(true);

    const result = parseConfigurationImport(text);
    expect(result).toEqual({ ok: true, configurations: configs });
  });

  it("serializes an empty list", () => {
    const parsed = JSON.parse(serializeConfigurationFile([], NOW));
    expect(parsed.configurations).toEqual([]);
  });
});

describe("parseConfigurationImport", () => {
  it("accepts the envelope", () => {
    const result = parseConfigurationImport(JSON.stringify({ version: "1.0.0", configurations: [config("a")] }));
    expect(result.ok && result.configurations.map((c) => c.id)).toEqual(["a"]);
  });

  it("accepts a bare array", () => {
    const result = parseConfigurationImport(JSON.stringify([config("a"), config("b")]));
    expect(result.ok && result.configurations.length).toBe(2);
  });

  it('accepts a legacy "labels" key', () => {
    const result = parseConfigurationImport(JSON.stringify({ labels: [config("legacy")] }));
    expect(result.ok && result.configurations[0].id).toBe("legacy");
  });

  it('prefers "configurations" when both keys are present', () => {
    const result = parseConfigurationImport(
      JSON.stringify({ configurations: [config("new")], labels: [config("old")] })
    );
    expect(result.ok && result.configurations.map((c) => c.id)).toEqual(["new"]);
  });

  it("accepts an empty list", () => {
    expect(parseConfigurationImport('{"configurations": []}')).toEqual({ ok: true, configurations: [] });
  });

  it("ignores unknown properties", () => {
    const result = parseConfigurationImport(
      JSON.stringify({ extra: 1, configurations: [{ ...config("a"), futureField: true }] })
    );
    expect(result.ok).toBe(true);
  });

  it("applies schema defaults to optional fields", () => {
    const result = parseConfigurationImport(JSON.stringify([{ id: "min", name: "Minimal" }]));
    expect(result.ok && result.configurations[0]).toMatchObject({ id: "min", isActive: true, triggers: [], actions: [] });
  });

  it("rejects text that exceeds the maximum size limit", () => {
    const largeText = '{"a":"' + 'x'.repeat(MAX_IMPORT_SIZE_BYTES) + '"}';
    const result = parseConfigurationImport(largeText);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBe("The import exceeds the maximum size limit of 1 MB.");
    }
  });

  it("rejects empty text", () => {
    const result = parseConfigurationImport("   ");
    expect(result.ok).toBe(false);
  });

  it("rejects corrupted JSON with a syntax error message", () => {
    const result = parseConfigurationImport('{"configurations": [unclosed');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toStartWith("The JSON is not valid:");
  });

  it("rejects JSON without a configuration list", () => {
    for (const text of ['{"foo": []}', '"text"', "42", "null", '{"configurations": {}}']) {
      const result = parseConfigurationImport(text);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error).toContain("No configuration list found");
    }
  });

  it("rejects the whole import when one item is invalid and names the item", () => {
    const result = parseConfigurationImport(JSON.stringify([config("good"), { name: "No id" }, { id: "x", name: "" }]));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toBe("2 items are not valid. Nothing was imported.");
    expect(result.details).toHaveLength(2);
    expect(result.details[0]).toStartWith("Item 2:");
    expect(result.details[1]).toStartWith('Item 3 ("x"):');
  });

  it("uses the singular for one invalid item", () => {
    const result = parseConfigurationImport(JSON.stringify([config("good"), 42]));
    expect(!result.ok && result.error).toBe("1 item is not valid. Nothing was imported.");
  });

  it("rejects duplicate IDs and names each one once", () => {
    const result = parseConfigurationImport(
      JSON.stringify([config("config-1"), config("config-1", "Two"), config("config-1", "Three"), config("b")])
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toContain("Duplicate configuration IDs");
    expect(result.details).toEqual(['"config-1" is used more than once.']);
  });
});

describe("messages", () => {
  it("pluralizes counts", () => {
    expect(countLabel(0, "configuration")).toBe("0 configurations");
    expect(countLabel(1, "configuration")).toBe("1 configuration");
    expect(countLabel(3, "item")).toBe("3 items");
  });

  it("builds the success message", () => {
    expect(importSuccessMessage(1)).toBe("Imported 1 configuration");
    expect(importSuccessMessage(2)).toBe("Imported 2 configurations");
  });
});
