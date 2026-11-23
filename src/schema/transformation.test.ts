import { describe, expect, test } from "bun:test";
import { configurationSchema, transformationSchema } from "./configuration";

const base = { id: "c1", name: "C", triggers: [{ type: "domain", pattern: "app.test" }] };
const parseSteps = (transformations: unknown[]) =>
  configurationSchema.safeParse({ ...base, transformations });

describe("transformation step schema (specs/03-transform/spec.md §2)", () => {
  test("accepts one step of each operation with only its own parameters", () => {
    const steps = [
      { id: "a", operation: "to-upper", sourceVariable: "ENV" },
      { id: "b", operation: "to-lower", sourceVariable: "ENV", targetVariable: "ENV_LOW" },
      { id: "c", operation: "capitalize", sourceVariable: "ENV" },
      { id: "d", operation: "trim", sourceVariable: "ENV" },
      { id: "e", operation: "split-take", sourceVariable: "ENV", delimiter: "-", side: "right", count: 1 },
      { id: "f", operation: "slice", sourceVariable: "ENV", start: -4, end: 7 },
      { id: "g", operation: "truncate", sourceVariable: "ENV", length: 15, suffix: "..." },
      { id: "h", operation: "replace", sourceVariable: "ENV", search: "id_", replacement: "" },
      { id: "i", operation: "replace-all", sourceVariable: "ENV", search: "_" },
      { id: "j", operation: "regex-replace", sourceVariable: "ENV", pattern: "^v?(\\d+)", replacement: "v$1", flags: "gi" },
      { id: "k", operation: "url-decode", sourceVariable: "ENV", plusAsSpace: true },
      { id: "l", operation: "base64-decode", sourceVariable: "ENV" },
      { id: "m", operation: "lookup", sourceVariable: "ENV", map: { dev: "DEV" }, default: "PROD", caseSensitive: false },
    ];
    const result = parseSteps(steps);
    expect(result.success).toBe(true);
    expect(result.data?.transformations).toHaveLength(13);
  });

  test("transformations default to []", () => {
    const result = configurationSchema.safeParse(base);
    expect(result.success).toBe(true);
    expect(result.data?.transformations).toEqual([]);
  });

  test("rejects a parameter of another operation", () => {
    expect(
      transformationSchema.safeParse({ id: "t1", operation: "to-upper", sourceVariable: "ENV", delimiter: "-" }).success
    ).toBe(false);
  });

  test("rejects an unknown operation and the old operations-array shape", () => {
    expect(transformationSchema.safeParse({ id: "t1", operation: "uppercase", sourceVariable: "ENV" }).success).toBe(false);
    expect(
      transformationSchema.safeParse({ sourceVariable: "ENV", operations: [{ type: "lookup", map: {} }] }).success
    ).toBe(false);
  });

  test("requires id, operation and sourceVariable", () => {
    expect(transformationSchema.safeParse({ operation: "trim", sourceVariable: "ENV" }).success).toBe(false);
    expect(transformationSchema.safeParse({ id: "t1", sourceVariable: "ENV" }).success).toBe(false);
    expect(transformationSchema.safeParse({ id: "t1", operation: "trim" }).success).toBe(false);
  });

  test("variable names are bare: no $ prefix, no empty target", () => {
    expect(transformationSchema.safeParse({ id: "t1", operation: "trim", sourceVariable: "$ENV" }).success).toBe(false);
    expect(
      transformationSchema.safeParse({ id: "t1", operation: "trim", sourceVariable: "ENV", targetVariable: "" }).success
    ).toBe(false);
    expect(
      transformationSchema.safeParse({ id: "t1", operation: "trim", sourceVariable: "ENV", targetVariable: "1X" }).success
    ).toBe(false);
  });

  test("rejects values outside the stated ranges", () => {
    const bad = [
      { id: "t", operation: "split-take", sourceVariable: "A", count: 0 },
      { id: "t", operation: "split-take", sourceVariable: "A", delimiter: "" },
      { id: "t", operation: "split-take", sourceVariable: "A", count: 1.5 },
      { id: "t", operation: "truncate", sourceVariable: "A", length: 0 },
      { id: "t", operation: "regex-replace", sourceVariable: "A", pattern: "a", flags: "y" },
      { id: "t", operation: "regex-replace", sourceVariable: "A", pattern: "a", flags: "gg" },
      { id: "t", operation: "replace", sourceVariable: "A" },
      { id: "t", operation: "lookup", sourceVariable: "A" },
    ];
    for (const step of bad) expect(transformationSchema.safeParse(step).success).toBe(false);
  });

  test("step ids must be unique within a configuration", () => {
    const result = parseSteps([
      { id: "t1", operation: "trim", sourceVariable: "A" },
      { id: "t1", operation: "to-upper", sourceVariable: "A" },
    ]);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].message).toContain('Duplicate step id "t1"');
  });
});
