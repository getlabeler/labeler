import { describe, expect, test } from "bun:test";
import {
  configurationSchema,
  cookieExtractionSchema,
  extractionSchema,
  metaExtractionSchema,
  storageExtractionSchema,
} from "./configuration";

describe("extraction schema keeps stored fields (specs/02-extract/url/regex-capture)", () => {
  test("captureIndex and captureName survive parsing, so reading and saving a configuration keeps them", () => {
    const ext = {
      id: "e1",
      type: "url",
      pattern: "^https?://(?<sub>[a-z]+)\\.",
      captureIndex: 1,
      captureName: "sub",
      targetVariable: "SUB",
    };
    expect(extractionSchema.parse(ext)).toEqual(ext);
    const config = configurationSchema.parse({
      id: "c",
      name: "C",
      triggers: [{ type: "domain", pattern: "127.0.0.1" }],
      extractions: [{ id: "q", type: "query_parameter", paramKey: "env", pattern: "^(\\w+)", captureIndex: 1, targetVariable: "ENV" }],
    });
    expect(config.extractions[0]).toEqual({
      id: "q",
      type: "query_parameter",
      paramKey: "env",
      pattern: "^(\\w+)",
      captureIndex: 1,
      targetVariable: "ENV",
    });
  });

  test("a missing captureIndex or captureName stays missing", () => {
    const parsed = extractionSchema.parse({ type: "url", key: "hash", targetVariable: "H" });
    expect("captureIndex" in parsed).toBe(false);
    expect("captureName" in parsed).toBe(false);
  });

  test("captureIndex must be an integer >= 0", () => {
    const base = { type: "url", pattern: "(a)", targetVariable: "A" };
    expect(extractionSchema.safeParse({ ...base, captureIndex: 0 }).success).toBe(true);
    expect(extractionSchema.safeParse({ ...base, captureIndex: -1 }).success).toBe(false);
    expect(extractionSchema.safeParse({ ...base, captureIndex: 1.5 }).success).toBe(false);
  });

  test("captureName must match RE2 named-group characters (^[A-Za-z0-9_]+$)", () => {
    const base = { type: "url", pattern: "(?<env>a)", targetVariable: "A" };
    expect(extractionSchema.safeParse({ ...base, captureName: "env" }).success).toBe(true);
    expect(extractionSchema.safeParse({ ...base, captureName: "env_1" }).success).toBe(true);
    expect(extractionSchema.safeParse({ ...base, captureName: "" }).success).toBe(false);
    expect(extractionSchema.safeParse({ ...base, captureName: "   " }).success).toBe(false);
    expect(extractionSchema.safeParse({ ...base, captureName: "env-1" }).success).toBe(false);
  });

  test("typed storage, cookie, and meta schemas accept captureIndex and captureName", () => {
    expect(
      storageExtractionSchema.parse({
        type: "localStorage",
        key: "k",
        pattern: "(?<a>\\w+):(?<b>\\w+)",
        captureIndex: 2,
        captureName: "b",
        targetVariable: "V",
      })
    ).toMatchObject({ captureIndex: 2, captureName: "b" });
    expect(
      cookieExtractionSchema.parse({
        type: "cookie",
        key: "k",
        pattern: "(\\w+):(\\w+)",
        captureIndex: 2,
        targetVariable: "V",
      })
    ).toMatchObject({ captureIndex: 2 });
    expect(
      metaExtractionSchema.parse({
        type: "meta",
        key: "k",
        pattern: "(?<env>\\w+)",
        captureName: "env",
        targetVariable: "V",
      })
    ).toMatchObject({ captureName: "env" });
  });
});
