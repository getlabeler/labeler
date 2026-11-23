import { describe, it, expect } from "bun:test";
import { resolveVariables, withResolvedVariables } from "./variable-resolution";
import { getActiveBanners, resolveTabActions, urlContextFromUrl } from "./pipeline-evaluator";
import { configurationSchema } from "../../schema/configuration";
import type { PageEvaluationContext } from "../context/page-context";

const config = configurationSchema.parse({
  id: "c",
  name: "C",
  triggers: [{ type: "domain", pattern: "*" }],
  extractions: [
    { type: "domain", sourceVariable: "SUBDOMAIN_1", targetVariable: "ENV" },
    { type: "query", targetVariable: "MISSING", paramKey: "nope" },
    { type: "query", targetVariable: "EMPTY", paramKey: "empty" },
    { type: "path", targetVariable: "P" },
  ],
  actions: [
    { type: "banner", position: "top", color: "#000", content: "{{ENV}}|{{MISSING}}|{{P}}" },
    { type: "tab_title", mode: "prefix", text: "{{ENV}}|{{MISSING}}|{{P}}" },
  ],
});

// Expected ENV per URL: a subdomain on a normal host; undefined on IP-only hosts and localhost.
const urls: Array<[string, string | undefined]> = [
  ["https://app.example.com/x?y=1", "app"],
  ["http://127.0.0.1:4100/path", undefined],
  ["http://localhost:4100/", undefined],
  ["https://app.example.com:8443/a", "app"],
];

describe("resolveVariables", () => {
  it("keeps missing values undefined, never empty string", () => {
    const ctx = urlContextFromUrl("http://127.0.0.1:4100/path") as PageEvaluationContext;
    const vars = resolveVariables(config, ctx);
    expect("MISSING" in vars).toBe(true);
    expect(vars.MISSING).toBeUndefined();
    expect(vars.P).toBe("/path");
  });

  it("tells an empty value from a missing value", () => {
    const ctx = urlContextFromUrl("https://app.example.com/x?empty&y=1") as PageEvaluationContext;
    const vars = resolveVariables(config, ctx);
    expect(vars.EMPTY).toBe("");
    expect(vars.MISSING).toBeUndefined();
    expect("MISSING" in vars).toBe(true);
  });

  it("does not fall back to a same-named query parameter", () => {
    const c = configurationSchema.parse({
      ...config,
      extractions: [{ type: "cookie", targetVariable: "y", key: "none" }],
      actions: [{ type: "tab_title", mode: "prefix", text: "[{{y}}]" }],
    });
    const ctx = urlContextFromUrl("https://app.example.com/?y=1") as PageEvaluationContext;
    expect(resolveTabActions(c, ctx)[0].text).toBe("[]");
  });

  for (const [url, env] of urls) {
    it(`banner and tab paths resolve the same variables for ${url}`, () => {
      const ctx = urlContextFromUrl(url) as PageEvaluationContext;
      const vars = resolveVariables(config, ctx);
      expect(vars.ENV).toBe(env);
      expect(vars.MISSING).toBeUndefined();
      const banner = getActiveBanners([config], ctx)[0].text;
      const tab = resolveTabActions(config, ctx)[0].text;
      const expected = `${vars.ENV ?? ""}|${vars.MISSING ?? ""}|${vars.P ?? ""}`;
      expect(banner).toBe(expected);
      expect(tab).toBe(expected);
      expect(withResolvedVariables(config, ctx).variables).toEqual(vars);
    });
  }
});
