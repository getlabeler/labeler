import { describe, expect, test } from "bun:test";
import { executeTransformations } from "./transform-evaluator";
import type { Transformation } from "../../schema/configuration";
import { configurationSchema } from "../../schema/configuration";
import { resolveVariables } from "../pipeline/variable-resolution";
import { urlContextFromUrl } from "../pipeline/pipeline-evaluator";
import type { PageEvaluationContext } from "../context/page-context";

const run = (step: Record<string, unknown>, input: string | undefined) =>
  executeTransformations([{ id: "t", sourceVariable: "IN", ...step } as Transformation], { IN: input }).IN;

describe("decoding spec: URL and Base64 Decoding Transformations", () => {
  test("Successful URL decoding", () => {
    expect(run({ operation: "url-decode" }, "admin%2Fuser%20portal%3Fenv%3Dqa")).toBe("admin/user portal?env=qa");
  });
  const plus: Array<[boolean, string]> = [
    [false, "a+b+c"],
    [true, "a b+c"],
  ];
  for (const [plusAsSpace, expected] of plus) {
    test(`Plus sign handling: plusAsSpace ${plusAsSpace}`, () => {
      expect(run({ operation: "url-decode", plusAsSpace }, "a+b%2Bc")).toBe(expected);
    });
  }
  test("Malformed URL sequence clears optional", () => {
    expect(run({ operation: "url-decode" }, "%E0%A4%A")).toBeUndefined();
  });
  test("Successful Base64 decoding", () => {
    expect(run({ operation: "base64-decode" }, "cHJvZC1jbHVzdGVyLTAx")).toBe("prod-cluster-01");
  });
  const alphabets: Array<[string, string]> = [
    ["c3RhZ2luZw==", "staging"],
    ["c3RhZ2luZw", "staging"],
    ["cHJvZD8+", "prod?>"],
    ["cHJvZD8-", "prod?>"],
  ];
  for (const [encoded, decoded] of alphabets) {
    test(`Standard and URL-safe alphabets, with or without padding: ${encoded}`, () => {
      expect(run({ operation: "base64-decode" }, encoded)).toBe(decoded);
    });
  }
  test("Reading the payload of a JWT", () => {
    const out = executeTransformations(
      [
        { id: "1", operation: "split-take", sourceVariable: "JWT", targetVariable: "JWT_PAYLOAD", delimiter: ".", side: "left", count: 2 },
        { id: "2", operation: "split-take", sourceVariable: "JWT_PAYLOAD", delimiter: ".", side: "right", count: 1 },
        { id: "3", operation: "base64-decode", sourceVariable: "JWT_PAYLOAD" },
      ],
      { JWT: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJuYW1lIjoiWm_DqyIsImVudiI6InFhIn0.c2ln" }
    );
    expect(out.JWT_PAYLOAD).toBe('{"name":"Zoë","env":"qa"}');
  });
  test("Invalid Base64 data clears optional", () => {
    expect(run({ operation: "base64-decode" }, "not===valid@@base64")).toBeUndefined();
  });
  test("the transform spec's failure example clears the value", () => {
    expect(run({ operation: "base64-decode" }, "invalid-base64-%%")).toBeUndefined();
  });
  const invalid: Array<[string, string]> = [
    ["whitespace", "c3Rh Z2luZw=="],
    ["a newline", "c3RhZ2luZw==\n"],
    ["wrong padding length", "c3RhZ2luZw="],
    ["padding in the middle", "c3Rh=Z2luZw"],
    ["too much padding", "YQ==="],
    ["impossible length (4n+1)", "c3RhZ"],
    ["invalid UTF-8 bytes", "/w=="],
  ];
  for (const [why, value] of invalid) {
    test(`clears the value for ${why}`, () => {
      expect(run({ operation: "base64-decode" }, value)).toBeUndefined();
    });
  }
  test("an empty input is a normal value; undefined stays undefined", () => {
    expect(run({ operation: "base64-decode" }, "")).toBe("");
    expect(run({ operation: "url-decode" }, "")).toBe("");
    expect(run({ operation: "base64-decode" }, undefined)).toBeUndefined();
    expect(run({ operation: "url-decode" }, undefined)).toBeUndefined();
  });
});

describe("pipeline: url-decode of a cookie-style value on normal, IP and port hosts", () => {
  const config = configurationSchema.parse({
    id: "url",
    name: "URL",
    triggers: [{ type: "host", pattern: "*" }],
    extractions: [{ type: "url", part: "pathname", targetVariable: "PATH" }],
    transformations: [
      { id: "1", operation: "split-take", sourceVariable: "PATH", targetVariable: "RAW", delimiter: "/", side: "right" },
      { id: "2", operation: "url-decode", sourceVariable: "RAW", targetVariable: "PLUS", plusAsSpace: true },
      { id: "3", operation: "url-decode", sourceVariable: "MISSING", targetVariable: "GONE" },
    ],
    actions: [],
  });
  for (const host of ["https://app.example.com", "https://app.example.com:8443", "http://10.0.0.5:3000", "http://10.0.0.5"]) {
    test(`decodes on ${host}; a missing input stays undefined`, () => {
      // The path extraction already percent-decodes once, so %252B arrives as %2B.
      const vars = resolveVariables(config, urlContextFromUrl(`${host}/a/hello+world%252B`) as PageEvaluationContext);
      expect(vars.RAW).toBe("hello+world%2B");
      expect(vars.PLUS).toBe("hello world+");
      expect("GONE" in vars).toBe(true);
      expect(vars.GONE).toBeUndefined();
    });
  }
});

describe("pipeline: JWT from a query parameter, on normal, IP and port hosts", () => {
  const config = configurationSchema.parse({
    id: "jwt",
    name: "JWT",
    triggers: [{ type: "host", pattern: "*" }],
    extractions: [{ type: "query", targetVariable: "TOKEN", key: "token" }],
    transformations: [
      { id: "1", operation: "split-take", sourceVariable: "TOKEN", targetVariable: "PAYLOAD", delimiter: ".", count: 2 },
      { id: "2", operation: "split-take", sourceVariable: "PAYLOAD", delimiter: ".", side: "right" },
      { id: "3", operation: "base64-decode", sourceVariable: "PAYLOAD" },
    ],
    actions: [],
  });
  const token = "eyJhbGciOiJIUzI1NiJ9.eyJlbnYiOiJwcm9kIn0.c2ln";
  for (const host of ["https://app.example.com", "https://app.example.com:8443", "http://10.0.0.5:3000", "http://10.0.0.5"]) {
    test(`decodes the payload on ${host}, and leaves it undefined without a token`, () => {
      const vars = resolveVariables(config, urlContextFromUrl(`${host}/?token=${token}`) as PageEvaluationContext);
      expect(vars.PAYLOAD).toBe('{"env":"prod"}');
      const missing = resolveVariables(config, urlContextFromUrl(`${host}/`) as PageEvaluationContext);
      expect("PAYLOAD" in missing).toBe(true);
      expect(missing.PAYLOAD).toBeUndefined();
    });
  }
});
