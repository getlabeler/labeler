import { describe, expect, test } from "bun:test";
import { configurationSchema, extractionSchema } from "./configuration";

describe("extraction schema keeps stored fields (specs/02-extract/url/regex-capture)", () => {
  test("captureIndex survives parsing, so reading and saving a configuration keeps it", () => {
    const ext = { id: "e1", type: "url", pattern: "^https?://([a-z]+)\\.", captureIndex: 1, targetVariable: "SUB" };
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

  test("a missing captureIndex stays missing", () => {
    const parsed = extractionSchema.parse({ type: "url", key: "hash", targetVariable: "H" });
    expect("captureIndex" in parsed).toBe(false);
  });

  test("captureIndex must be an integer >= 0", () => {
    const base = { type: "url", pattern: "(a)", targetVariable: "A" };
    expect(extractionSchema.safeParse({ ...base, captureIndex: 0 }).success).toBe(true);
    expect(extractionSchema.safeParse({ ...base, captureIndex: -1 }).success).toBe(false);
    expect(extractionSchema.safeParse({ ...base, captureIndex: 1.5 }).success).toBe(false);
  });
});
