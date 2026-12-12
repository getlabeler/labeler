import { describe, it, expect } from "bun:test";
import {
  buildConfigurationFile,
  countLabel,
  importSuccessMessage,
  parseConfigurationImport,
  serializeConfigurationFile,
  MAX_IMPORT_SIZE_BYTES,
} from "./config-transfer";
import { configurationFileSchema } from "../schema/configuration-file";
import type { Configuration } from "../schema/configuration";
import { NEWER_SCHEMA_VERSION_ERROR } from "../schema/parse";
import { SCHEMA_VERSION } from "../schema/values";

const config = (id: string, name = id, extra: Partial<Configuration> = {}): Configuration => ({
  id,
  name,
  enabled: true,
  triggers: [{ type: "host", pattern: `${id}.example.com` }],
  actions: [{ type: "page-border", color: "#FF0000", width: 4 }],
  ...extra,
});

const wrap = (configurations: unknown[], extra: Record<string, unknown> = {}) =>
  JSON.stringify({ schemaVersion: SCHEMA_VERSION, configurations, ...extra });

const NOW = new Date("2026-12-12T10:00:00.000Z");

describe("export", () => {
  it("builds the canonical v1 envelope with schemaVersion, metadata, and configurations in order", () => {
    const file = buildConfigurationFile([config("a"), config("b")], NOW);
    expect(file.schemaVersion).toBe(1);
    expect(file.$schema).toContain("config.schema.json");
    expect(file.metadata).toEqual({ name: "Exported Labeler Rules", updatedAt: "2026-12-12T10:00:00.000Z" });
    expect(file.configurations.map((c) => c.id)).toEqual(["a", "b"]);
  });

  it("serializes formatted JSON that matches the file schema and re-imports unchanged", () => {
    const configs = [config("a"), config("b")];
    const text = serializeConfigurationFile(configs, NOW);
    expect(text).toContain('\n  "schemaVersion": 1');
    expect(text.endsWith("\n")).toBe(true);
    expect(configurationFileSchema.safeParse(JSON.parse(text)).success).toBe(true);

    const result = parseConfigurationImport(text);
    expect(result).toEqual({ ok: true, configurations: configs, warnings: [] });
  });

  it("serializes an empty list", () => {
    const parsed = JSON.parse(serializeConfigurationFile([], NOW));
    expect(parsed.schemaVersion).toBe(1);
    expect(parsed.configurations).toEqual([]);
  });
});

describe("parseConfigurationImport", () => {
  it("accepts a canonical v1 envelope", () => {
    const result = parseConfigurationImport(wrap([config("a")]));
    expect(result.ok && result.configurations.map((c) => c.id)).toEqual(["a"]);
  });

  it("accepts an empty configuration list", () => {
    expect(parseConfigurationImport(wrap([]))).toEqual({ ok: true, configurations: [], warnings: [] });
  });

  it("rejects schemaVersion > 1 with the upgrade message", () => {
    const result = parseConfigurationImport(JSON.stringify({ schemaVersion: 2, configurations: [] }));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toBe(NEWER_SCHEMA_VERSION_ERROR);
  });

  it("rejects bare arrays, legacy labels, missing schemaVersion, and unknown properties", () => {
    for (const text of [
      JSON.stringify([config("a")]),
      JSON.stringify({ labels: [config("a")] }),
      JSON.stringify({ version: "1.0.0", configurations: [config("a")] }),
      wrap([config("a")], { sync: { url: "https://example.com" } }),
      wrap([{ ...config("a"), futureField: true }]),
    ]) {
      expect(parseConfigurationImport(text).ok).toBe(false);
    }
  });

  it("does not mutate optional fields when parsing", () => {
    const minimal: Configuration = {
      id: "min",
      name: "Minimal",
      triggers: [{ type: "host", pattern: "min.test" }],
    };
    const result = parseConfigurationImport(wrap([minimal]));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.configurations[0]).toEqual(minimal);
      expect("enabled" in result.configurations[0]).toBe(false);
      expect("actions" in result.configurations[0]).toBe(false);
    }
  });

  it("rejects text that exceeds the maximum size limit", () => {
    const largeText = '{"a":"' + "x".repeat(MAX_IMPORT_SIZE_BYTES) + '"}';
    const result = parseConfigurationImport(largeText);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBe("The import exceeds the maximum size limit of 1 MB.");
    }
  });

  it("rejects empty text and corrupted JSON", () => {
    expect(parseConfigurationImport("   ").ok).toBe(false);
    const badJson = parseConfigurationImport('{"configurations": [unclosed');
    expect(badJson.ok).toBe(false);
    if (!badJson.ok) expect(badJson.error).toStartWith("The JSON is not valid:");
  });

  it("rejects the whole import when items fail Layer 1 and names each item", () => {
    const result = parseConfigurationImport(
      wrap([
        config("good"),
        { name: "No id", triggers: [{ type: "host", pattern: "x.test" }] },
        { id: "x", name: "   ", triggers: [{ type: "host", pattern: "x.test" }] },
      ])
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toBe("2 items are not valid. Nothing was imported.");
    expect(result.details).toHaveLength(2);
    expect(result.details[0]).toStartWith("Item 2:");
    expect(result.details[1]).toStartWith('Item 3 ("x"):');
  });

  it("uses the singular for one invalid item", () => {
    const result = parseConfigurationImport(wrap([config("good"), 42]));
    expect(!result.ok && result.error).toBe("1 item is not valid. Nothing was imported.");
  });

  it("blocks on Layer 2 errors (duplicate IDs, undeclared template, invalid regex)", () => {
    const dup = parseConfigurationImport(wrap([config("config-1"), config("config-1", "Two")]));
    expect(dup.ok).toBe(false);
    if (!dup.ok) {
      expect(dup.error).toContain("Duplicate configuration IDs");
      expect(dup.details[0]).toContain('"config-1"');
    }

    const badTemplate = parseConfigurationImport(
      wrap([config("bad-tpl", "Bad", { actions: [{ type: "banner", text: "{{$MISSING}}" }] })])
    );
    expect(badTemplate.ok).toBe(false);
  });

  it("allows Layer 2 warnings (such as an invalid predicate) and returns them", () => {
    const result = parseConfigurationImport(
      wrap([
        config("warn-pred", "Warn", {
          actions: [{ type: "banner", text: "PROD", predicate: "$UNDECLARED == 'prod'" }],
        }),
      ])
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.configurations).toHaveLength(1);
      expect(result.warnings).toHaveLength(1);
    }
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
