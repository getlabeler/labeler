import { describe, expect, test } from "bun:test";
import { executeTransformations } from "./transform-evaluator";
import type { Transformation } from "../../schema/configuration";
import { configurationSchema } from "../../schema/configuration";
import { getActiveBanners, urlContextFromUrl } from "../pipeline/pipeline-evaluator";
import { resolveVariables } from "../pipeline/variable-resolution";
import type { PageEvaluationContext } from "../context/page-context";

const run = (step: Record<string, unknown>, input: string | undefined) =>
  executeTransformations([{ id: "t", sourceVariable: "IN", ...step } as Transformation], { IN: input }).IN;

describe("split-substring spec: Splitting and Substring Operations", () => {
  test("Split and take from left side", () => {
    expect(run({ operation: "split-take", delimiter: "-", side: "left", count: 2 }, "k8s-prod-us-east-1")).toBe("k8s-prod");
  });
  test("Split and take from right side", () => {
    expect(run({ operation: "split-take", delimiter: "-", side: "right", count: 2 }, "k8s-prod-us-east-1")).toBe("east-1");
  });
  test("Delimiter not found returns the whole string", () => {
    expect(run({ operation: "split-take", delimiter: "-", side: "left", count: 2 }, "standalone")).toBe("standalone");
  });
  test("Leading delimiter produces an empty first segment", () => {
    const out = run({ operation: "split-take", delimiter: "/", side: "left", count: 1 }, "/apps/billing");
    expect(out).toBe("");
    expect(out).toBeDefined();
  });
  test("Slice character range", () => {
    expect(run({ operation: "slice", start: 0, end: 7 }, "a1b2c3d4e5f6")).toBe("a1b2c3d");
  });
  test("Slice with a negative start counts from the end", () => {
    expect(run({ operation: "slice", start: -4 }, "a1b2c3d4e5f6")).toBe("e5f6");
  });
  test("Truncate string exceeding maximum length", () => {
    expect(run({ operation: "truncate", length: 18, suffix: "..." }, "Customer Dashboard - Billing Overview")).toBe(
      "Customer Dashboard..."
    );
  });
  test("Truncate with an empty suffix adds nothing", () => {
    expect(run({ operation: "truncate", length: 18, suffix: "" }, "Customer Dashboard - Billing Overview")).toBe(
      "Customer Dashboard"
    );
  });
  test("Truncate without a suffix uses the default", () => {
    expect(run({ operation: "truncate", length: 18 }, "Customer Dashboard - Billing Overview")).toBe(
      "Customer Dashboard..."
    );
  });
  test("Truncate string under maximum length remains unchanged", () => {
    expect(run({ operation: "truncate", length: 10, suffix: "..." }, "Short")).toBe("Short");
  });
  test("Empty input stays an empty string", () => {
    const out = run({ operation: "split-take", delimiter: "-", side: "left", count: 1 }, "");
    expect(out).toBe("");
    expect(out).toBeDefined();
  });
  test("Truncate never cuts an emoji into parts", () => {
    expect(run({ operation: "truncate", length: 1, suffix: "..." }, "🇩🇪 production")).toBe("🇩🇪...");
  });
  test("Slice counts an emoji as one character", () => {
    expect(run({ operation: "slice", start: 1 }, "👩‍💻dev")).toBe("dev");
  });

  test("defaults: split-take uses '-', left, 1; truncate uses 20 and '...'", () => {
    expect(run({ operation: "split-take" }, "qa-west-01")).toBe("qa");
    expect(run({ operation: "truncate" }, "x".repeat(21))).toBe("x".repeat(20) + "...");
    expect(run({ operation: "truncate" }, "x".repeat(20))).toBe("x".repeat(20));
  });
  test("count larger than the segments returns all segments; empty segments count", () => {
    expect(run({ operation: "split-take", delimiter: ".", count: 9 }, "a.b.c")).toBe("a.b.c");
    expect(run({ operation: "split-take", delimiter: "-", side: "right", count: 2 }, "a--b")).toBe("-b");
  });
  test("slice clamps out-of-range indexes and gives '' when start >= end", () => {
    expect(run({ operation: "slice", start: 2, end: 99 }, "abcd")).toBe("cd");
    expect(run({ operation: "slice", start: 3, end: 1 }, "abcd")).toBe("");
    expect(run({ operation: "slice", start: -99 }, "abcd")).toBe("abcd");
  });
  test("undefined input stays undefined for all string operations", () => {
    for (const op of ["split-take", "slice", "truncate", "replace", "replace-all"]) {
      expect(run({ operation: op, search: "x" }, undefined)).toBeUndefined();
    }
  });
});

describe("find-replace spec: literal operations", () => {
  test("Literal replace replaces first match only", () => {
    expect(run({ operation: "replace", search: "foo", replacement: "baz" }, "foo-bar-foo")).toBe("baz-bar-foo");
  });
  test("Literal replace-all replaces all matches", () => {
    expect(run({ operation: "replace-all", search: "foo", replacement: "baz" }, "foo-bar-foo")).toBe("baz-bar-baz");
  });
  test("Literal replacement does not expand dollar patterns", () => {
    expect(run({ operation: "replace", search: "price", replacement: "$&-$1" }, "price")).toBe("$&-$1");
    expect(run({ operation: "replace-all", search: "a", replacement: "$&$'" }, "aa")).toBe("$&$'$&$'");
  });
  test("an empty search returns the input; replacement defaults to ''", () => {
    expect(run({ operation: "replace", search: "" }, "abc")).toBe("abc");
    expect(run({ operation: "replace-all", search: "" }, "abc")).toBe("abc");
    expect(run({ operation: "replace-all", search: "_" }, "a_b_c")).toBe("abc");
  });
  test("a missing search (unvalidated input) returns the input, never matches the text 'undefined'", () => {
    expect(run({ operation: "replace" }, "cluster-undefined-01")).toBe("cluster-undefined-01");
    expect(run({ operation: "replace-all" }, "cluster-undefined-01")).toBe("cluster-undefined-01");
  });
  test("search text is literal, not a regular expression", () => {
    expect(run({ operation: "replace-all", search: ".", replacement: "-" }, "a.b.c")).toBe("a-b-c");
  });
});

describe("lookup-table spec: Lookup Table Dictionary Mapping", () => {
  const map = { dev: "Development", stage: "Staging Preview", prod: "Production (Live)" };
  const examples: Array<[string, string]> = [
    ["dev", "Development"],
    ["stage", "Staging Preview"],
    ["prod", "Production (Live)"],
    ["PROD", "Production (Live)"],
    ["qa", "Unknown Env"],
  ];
  for (const [input, expected] of examples) {
    test(`Mapping ${input} -> ${expected}`, () => {
      expect(run({ operation: "lookup", map, default: "Unknown Env" }, input)).toBe(expected);
    });
  }
  test("Case-sensitive lookup does not match a different case", () => {
    expect(run({ operation: "lookup", caseSensitive: true, default: "Unknown Env", map: { prod: "Production (Live)" } }, "PROD")).toBe(
      "Unknown Env"
    );
  });
  test("No match and no default keeps the original value", () => {
    expect(run({ operation: "lookup", map: { prod: "Production (Live)" } }, "qa")).toBe("qa");
  });
  test("Undefined input receives the default, and the source stays undefined", () => {
    const out = executeTransformations(
      [{ id: "t", operation: "lookup", sourceVariable: "ENV_CODE", targetVariable: "ENV_NAME", map: { prod: "P" }, default: "Unknown Env" }],
      { ENV_CODE: undefined }
    );
    expect(out.ENV_NAME).toBe("Unknown Env");
    expect(out.ENV_CODE).toBeUndefined();
  });
  test("Undefined input without a default stays undefined", () => {
    expect(run({ operation: "lookup", map: { prod: "P" } }, undefined)).toBeUndefined();
  });
  test("keys that differ only in case: the first key in map order wins", () => {
    expect(run({ operation: "lookup", map: { Prod: "first", prod: "second" } }, "PROD")).toBe("first");
  });
  test("an empty-string input matches a '' key, or else gets the default", () => {
    expect(run({ operation: "lookup", map: { "": "blank" }, default: "D" }, "")).toBe("blank");
    expect(run({ operation: "lookup", map: { x: "y" }, default: "D" }, "")).toBe("D");
  });
  test("a '__proto__' key from stored JSON is matched as a normal key", () => {
    const map = JSON.parse('{"__proto__":"P"}') as Record<string, string>;
    expect(run({ operation: "lookup", map, caseSensitive: true }, "__proto__")).toBe("P");
    expect(run({ operation: "lookup", map }, "__PROTO__")).toBe("P");
  });
  test("only own keys are read: toString is not a match", () => {
    expect(run({ operation: "lookup", caseSensitive: true, map: {} }, "toString")).toBe("toString");
    expect(run({ operation: "lookup", map: {} }, "constructor")).toBe("constructor");
  });
});

describe("pipeline: split + lookup chain on real URLs, including IP hosts and ports", () => {
  const config = configurationSchema.parse({
    id: "c",
    name: "C",
    triggers: [{ type: "domain", pattern: "*" }],
    extractions: [{ type: "domain", sourceVariable: "SUBDOMAIN_1", targetVariable: "SUB" }],
    transformations: [
      { id: "1", operation: "split-take", sourceVariable: "SUB", targetVariable: "CODE", delimiter: "-" },
      { id: "2", operation: "lookup", sourceVariable: "CODE", targetVariable: "ENV", map: { qa: "QA environment" }, default: "PROD" },
    ],
    actions: [{ type: "banner", position: "top", color: "#000", content: "{{$ENV}}" }],
  });
  const cases: Array<[string, string]> = [
    ["https://qa-west-01.example.com/", "QA environment"],
    ["https://qa-west-01.example.com:8443/", "QA environment"],
    ["https://example.com/", "PROD"],
    ["http://10.0.0.5:3000/", "PROD"],
    ["http://10.0.0.5/", "PROD"],
  ];
  for (const [url, expected] of cases) {
    test(`${url} -> ${expected}`, () => {
      expect(getActiveBanners([config], urlContextFromUrl(url) as PageEvaluationContext)[0].text).toBe(expected);
    });
  }
  for (const url of ["http://10.0.0.5:3000/", "http://10.0.0.5/", "https://example.com/", "https://example.com:8443/"]) {
    test(`intermediate values stay undefined, never "", on ${url}`, () => {
      const vars = resolveVariables(config, urlContextFromUrl(url) as PageEvaluationContext);
      for (const name of ["SUB", "CODE"]) {
        expect(name in vars).toBe(true);
        expect(vars[name]).toBeUndefined();
      }
      expect(vars.ENV).toBe("PROD");
    });
  }
});
