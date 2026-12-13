import { describe, expect, test } from "bun:test";
import { configurationSchema, extractionSchema, type Extraction } from "./configuration";

describe("v1 extraction schema", () => {
  test("accepts every canonical extraction variant without mutating fields", () => {
    const extractions: Extraction[] = [
      { id: "e-dom", type: "domain", part: "domain", targetVariable: "DOM" },
      { id: "e-tld", type: "domain", part: "tld", targetVariable: "TLD" },
      { id: "e-sub", type: "subdomain", index: 2, targetVariable: "SUB", defaultValue: "none" },
      { type: "subdomain", targetVariable: "SUB1" },
      { id: "e-url", type: "url", part: "pathname", targetVariable: "PATH", capture: { pattern: "^/([^/]+)", group: 1 } },
      { id: "e-href", type: "url", part: "href", targetVariable: "HREF" },
      { id: "e-q", type: "query", key: "env", targetVariable: "ENV" },
      {
        id: "e-cookie",
        type: "cookie",
        key: "session_info",
        jsonPath: "user.role",
        capture: { pattern: "^role_(?<role>[a-z]+)$", group: "role" },
        targetVariable: "ROLE",
      },
      { id: "e-ls", type: "local-storage", key: "tenant", jsonPath: "id", targetVariable: "LS_TENANT" },
      { id: "e-ss", type: "session-storage", key: "email", targetVariable: "SS_EMAIL" },
      {
        id: "e-meta",
        type: "meta",
        key: "og:site_name",
        attribute: "property",
        jsonPath: "account",
        targetVariable: "META_ACC",
      },
    ];

    const config = configurationSchema.parse({
      id: "c",
      name: "C",
      triggers: [{ type: "host", pattern: "app.example.com" }],
      extractions,
    });
    expect(config.extractions).toEqual(extractions);
  });

  test("preserves omitted optional fields without injecting defaults", () => {
    const parsed = extractionSchema.parse({ type: "url", part: "hash", targetVariable: "H" });
    expect("id" in parsed).toBe(false);
    expect("capture" in parsed).toBe(false);
    expect("defaultValue" in parsed).toBe(false);
  });

  test("validates capture.group as integer >= 0 or RE2 named group", () => {
    const base = { type: "url" as const, part: "href" as const, targetVariable: "A" };
    expect(extractionSchema.safeParse({ ...base, capture: { pattern: "(a)", group: 0 } }).success).toBe(true);
    expect(extractionSchema.safeParse({ ...base, capture: { pattern: "(a)", group: 2 } }).success).toBe(true);
    expect(extractionSchema.safeParse({ ...base, capture: { pattern: "(?<env>a)", group: "env_1" } }).success).toBe(true);
    expect(extractionSchema.safeParse({ ...base, capture: { pattern: "(a)" } }).success).toBe(true);

    expect(extractionSchema.safeParse({ ...base, capture: { pattern: "(a)", group: -1 } }).success).toBe(false);
    expect(extractionSchema.safeParse({ ...base, capture: { pattern: "(a)", group: 1.5 } }).success).toBe(false);
    expect(extractionSchema.safeParse({ ...base, capture: { pattern: "(a)", group: "" } }).success).toBe(false);
    expect(extractionSchema.safeParse({ ...base, capture: { pattern: "(a)", group: "env-1" } }).success).toBe(false);
    expect(extractionSchema.safeParse({ ...base, capture: { pattern: "   " } }).success).toBe(false);
  });

  test("rejects unknown keys, empty objects, legacy names, and invalid ranges", () => {
    const bad = [
      {},
      { type: "domain", part: "hostname", targetVariable: "H" },
      { type: "domain", sourceVariable: "DOMAIN", targetVariable: "D" },
      { type: "subdomain", index: 0, targetVariable: "S" },
      { type: "subdomain", index: 1.5, targetVariable: "S" },
      { type: "path", targetVariable: "P" },
      { type: "query_parameter", paramKey: "env", targetVariable: "E" },
      { type: "query", key: "   ", targetVariable: "E" },
      { type: "localStorage", key: "k", targetVariable: "V" },
      { type: "sessionStorage", key: "k", targetVariable: "V" },
      { type: "cookie", key: "k", jsonPath: "   ", targetVariable: "V" },
      { type: "meta", key: "k", metaAttribute: "name", targetVariable: "V" },
      { type: "url", part: "href", targetVariable: "$V" },
      { type: "url", part: "href", targetVariable: "V", extraField: true },
    ];

    for (const item of bad) {
      expect(extractionSchema.safeParse(item).success).toBe(false);
    }
  });
});
