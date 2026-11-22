import { describe, expect, test } from "bun:test";
import { interpolateString } from "./banner-resolver";
import { getActiveBanners } from "../pipeline/pipeline-evaluator";
import { executeExtractions } from "../extractions/extraction-evaluator";
import type { PageEvaluationContext } from "../context/page-context";
import { configurationSchema } from "../../schema/configuration";

function ctxFor(
  url: string,
  variables?: Record<string, string | undefined>
): PageEvaluationContext {
  const u = new URL(url);
  return {
    hostname: u.hostname,
    pathname: u.pathname,
    search: u.search,
    href: u.href,
    cookies: {},
    localStorage: {},
    sessionStorage: {},
    ...(variables ? { variables } : {}),
  };
}

// specs/02-extract/spec.md §5: a declared variable that is not set is `undefined`,
// distinct from "" — it must never be silently filled in from the URL query string.
describe("interpolateString: declared-but-undefined variable vs same-named query param", () => {
  test("declared 'env' = undefined does not fall back to ?env=prod (domain host)", () => {
    const ctx = ctxFor("https://example.com/?env=prod", { env: undefined });
    expect(interpolateString("{{env}}", ctx)).toBe("");
  });

  test("declared 'env' = undefined does not fall back to ?env=prod (IP host with port)", () => {
    const ctx = ctxFor("http://10.0.0.5:8080/?env=prod", { env: undefined });
    expect(interpolateString("{{env}}", ctx)).toBe("");
  });

  test("declared 'env' = undefined referenced as {{$env}} does not fall back to query", () => {
    const ctx = ctxFor("http://10.0.0.5:8080/?env=prod", { env: undefined });
    expect(interpolateString("{{$env}}", ctx)).toBe("");
  });

  test("declared 'env' = '' (empty) renders empty, not the query param", () => {
    const ctx = ctxFor("http://10.0.0.5:8080/?env=prod", { env: "" });
    expect(interpolateString("[{{env}}]", ctx)).toBe("[]");
  });

  test("declared 'env' with a value wins over the query param", () => {
    const ctx = ctxFor("http://10.0.0.5:8080/?env=prod", { env: "staging" });
    expect(interpolateString("{{env}}", ctx)).toBe("staging");
  });

  test("undeclared variable still falls back to query param (IP host with port)", () => {
    const ctx = ctxFor("http://10.0.0.5:8080/?env=prod", { OTHER: "x" });
    expect(interpolateString("{{env}}", ctx)).toBe("prod");
  });

  test("no variables at all still falls back to query param (IP host with port)", () => {
    const ctx = ctxFor("http://10.0.0.5:8080/?env=prod");
    expect(interpolateString("{{env}}", ctx)).toBe("prod");
  });
});

describe("pipeline: domain extraction yielding undefined is not filled from the URL", () => {
  function reproConfig() {
    return configurationSchema.parse({
      id: "c1",
      name: "Repro",
      triggers: [{ type: "regex", pattern: ".*" }],
      extractions: [{ type: "domain", sourceVariable: "SUBDOMAIN_1", targetVariable: "env" }],
      actions: [{ type: "banner", text: "{{env}}" }],
    });
  }

  test("SUBDOMAIN_1 on example.com -> env undefined; '{{env}}' with ?env=prod renders ''", () => {
    const ctx = ctxFor("https://example.com/?env=prod");
    const vars = executeExtractions(reproConfig().extractions, ctx);
    expect("env" in vars).toBe(true);
    expect(vars.env).toBeUndefined();

    const banners = getActiveBanners([reproConfig()], ctx);
    expect(banners).toHaveLength(1);
    expect(banners[0].text).toBe("");
  });

  // IP-only system: use a query_parameter extraction whose target is absent, so the
  // test isolates interpolation from domain decomposition of IP hosts.
  test("IP host with port: missing query_parameter extraction into 'env' does not leak ?env=prod", () => {
    const conf = configurationSchema.parse({
      id: "c2",
      name: "Repro IP",
      triggers: [{ type: "regex", pattern: ".*" }],
      extractions: [{ type: "query_parameter", paramKey: "stage", targetVariable: "env" }],
      actions: [{ type: "banner", text: "ENV: {{env}}" }],
    });
    const ctx = ctxFor("http://10.0.0.5:8080/?env=prod");
    const vars = executeExtractions(conf.extractions, ctx);
    expect("env" in vars).toBe(true);
    expect(vars.env).toBeUndefined();

    const banners = getActiveBanners([conf], ctx);
    expect(banners).toHaveLength(1);
    expect(banners[0].text).toBe("ENV: ");
  });
});
