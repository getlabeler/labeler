import { describe, expect, test } from "bun:test";
import type { Configuration } from "./configuration";
import {
  checkSchemaVersion,
  NEWER_SCHEMA_VERSION_ERROR,
  parseConfigurationFile,
  parseConfigurationItem,
  parseSingleConfiguration,
  parseStoredLibrary,
} from "./parse";

const validConfig = (overrides: Partial<Configuration> = {}): Configuration => ({
  id: "prod-1",
  name: "Production Guard",
  triggers: [{ type: "host", pattern: "prod.example.com" }],
  actions: [{ type: "banner", text: "PRODUCTION" }],
  ...overrides,
});

describe("pre-parse schemaVersion gate & parseConfigurationFile", () => {
  test("rejects schemaVersion > 1 immediately with the upgrade message", () => {
    const res = parseConfigurationFile({
      schemaVersion: 2,
      unknownFutureField: true,
      configurations: "not-even-an-array",
    });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.kind).toBe("version");
      expect(res.error).toBe(NEWER_SCHEMA_VERSION_ERROR);
    }
  });

  test("rejects missing or non-1 schemaVersion with a clear v1 error", () => {
    for (const raw of [
      { configurations: [] },
      { version: "1.0.0", configurations: [] },
      { schemaVersion: "1", configurations: [] },
      { schemaVersion: 0, configurations: [] },
      { labels: [validConfig()] },
      [validConfig()],
    ]) {
      const res = parseConfigurationFile(raw);
      expect(res.ok).toBe(false);
    }
  });

  test("accepts valid v1 file with ISO datetime or ISO date metadata.updatedAt without mutating whitespace", () => {
    const cfg = validConfig({ name: "  Keep Spaces  " });
    for (const updatedAt of ["2026-12-12T20:00:00Z", "2026-12-12T20:00:00+02:00", "2026-12-12"]) {
      const res = parseConfigurationFile({
        schemaVersion: 1,
        metadata: { name: "Rules", updatedAt },
        configurations: [cfg],
      });
      expect(res.ok).toBe(true);
      if (res.ok) {
        expect(res.configurations[0].name).toBe("  Keep Spaces  ");
      }
    }
  });

  test("rejects unknown keys on envelope, metadata, and configuration", () => {
    expect(
      parseConfigurationFile({ schemaVersion: 1, sync: { url: "https://example.com" }, configurations: [] }).ok
    ).toBe(false);
    expect(
      parseConfigurationFile({ schemaVersion: 1, metadata: { extra: 1 }, configurations: [] }).ok
    ).toBe(false);
    expect(
      parseConfigurationFile({ schemaVersion: 1, configurations: [{ ...validConfig(), extra: true }] }).ok
    ).toBe(false);
  });

  test("blocks on Layer 2 errors (duplicate id, invalid regex, undeclared template)", () => {
    const dup = parseConfigurationFile({
      schemaVersion: 1,
      configurations: [validConfig({ id: "same" }), validConfig({ id: "same", name: "Two" })],
    });
    expect(dup.ok).toBe(false);
    if (!dup.ok) {
      expect(dup.error).toContain("Duplicate configuration IDs");
      expect(dup.details[0]).toContain("same");
    }

    const badTpl = parseConfigurationFile({
      schemaVersion: 1,
      configurations: [validConfig({ actions: [{ type: "banner", text: "{{$MISSING}}" }] })],
    });
    expect(badTpl.ok).toBe(false);
    if (!badTpl.ok) {
      expect(badTpl.kind).toBe("semantic");
      expect(badTpl.details[0]).toContain("$MISSING");
    }
  });

  test("allows Layer 2 warnings (such as invalid predicate) and returns them", () => {
    const res = parseConfigurationFile({
      schemaVersion: 1,
      configurations: [
        validConfig({
          actions: [{ type: "banner", text: "PROD", predicate: "$UNDECLARED == 'prod'" }],
        }),
      ],
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.configurations).toHaveLength(1);
      expect(res.warnings).toHaveLength(1);
      expect(res.warnings[0].path).toEqual(["configurations", 0, "actions", 0, "predicate"]);
    }
  });
});

describe("parseStoredLibrary & parseConfigurationItem (Layer 1 only)", () => {
  test("skips invalid items per item without dropping valid configurations", () => {
    const res = parseStoredLibrary({
      schemaVersion: 1,
      configurations: [
        validConfig({ id: "good-1" }),
        { id: "bad", name: "   ", triggers: [{ type: "host", pattern: "a.test" }] },
        validConfig({ id: "good-2" }),
      ],
    });
    expect(res.versionError).toBeUndefined();
    expect(res.configs.map((c) => c.id)).toEqual(["good-1", "good-2"]);
    expect(res.rejected).toHaveLength(1);
    expect(res.rejected[0]).toMatchObject({ index: 1, id: "bad" });
    expect(res.items).toHaveLength(3);
  });

  test("does not run Layer 2 semantic checks on storage load (keeps configs even with semantic issues)", () => {
    const withSemanticIssue = validConfig({
      actions: [{ type: "banner", text: "{{$UNDECLARED}}" }],
    });
    expect(parseConfigurationItem(withSemanticIssue).ok).toBe(true);
    const res = parseStoredLibrary({ schemaVersion: 1, configurations: [withSemanticIssue] });
    expect(res.configs).toHaveLength(1);
    expect(res.rejected).toHaveLength(0);
  });

  test("returns versionError when stored library has schemaVersion > 1", () => {
    const res = parseStoredLibrary({ schemaVersion: 2, configurations: [] });
    expect(res.versionError).toBe(NEWER_SCHEMA_VERSION_ERROR);
    expect(res.configs).toEqual([]);
  });
});

describe("parseSingleConfiguration (Share / Paste)", () => {
  test("accepts a v1 envelope with 1 configuration OR a single bare Configuration object", () => {
    const cfg = validConfig();
    const fromEnv = parseSingleConfiguration({ schemaVersion: 1, configurations: [cfg] });
    expect(fromEnv.ok && fromEnv.configuration).toEqual(cfg);

    const fromBare = parseSingleConfiguration(cfg);
    expect(fromBare.ok && fromBare.configuration).toEqual(cfg);
  });

  test("rejects schemaVersion > 1, bare arrays, legacy labels, empty lists, and multi-config files", () => {
    const newer = parseSingleConfiguration({ schemaVersion: 2, configurations: [] });
    expect(!newer.ok && newer.error).toBe(NEWER_SCHEMA_VERSION_ERROR);

    const many = parseSingleConfiguration({
      schemaVersion: 1,
      configurations: [validConfig({ id: "a" }), validConfig({ id: "b" })],
    });
    expect(!many.ok && many.kind === "many" && many.count === 2).toBe(true);

    expect(parseSingleConfiguration([validConfig()]).ok).toBe(false);
    expect(parseSingleConfiguration({ labels: [validConfig()] }).ok).toBe(false);
    expect(parseSingleConfiguration({ schemaVersion: 1, configurations: [] }).ok).toBe(false);
    expect(parseSingleConfiguration({ foo: 1 }).ok).toBe(false);
  });

  test("Bug 9: checkSchemaVersion treats non-integer schemaVersion > 1 as invalid format, not newer Labeler", () => {
    const err = checkSchemaVersion({ schemaVersion: 1.5, configurations: [] });
    expect(err).not.toBeNull();
    expect(err).not.toBe(NEWER_SCHEMA_VERSION_ERROR);
    expect(err).toContain("Expected integer");
  });

  test("gives a clear Layer 1 error when a pasted bare configuration omits triggers", () => {
    const res = parseSingleConfiguration({ id: "c1", name: "Missing Triggers" });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.kind).toBe("invalid");
      expect(res.details.join(" ")).toContain("triggers");
    }
  });
});
