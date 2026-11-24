import { describe, expect, test } from "bun:test";
import { interpolateString, resolveActionToBanner } from "./banner-resolver";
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

// specs/04-action/corner-badges/spec.md: a corner badge is pinned to one of four corners.
// The side panel saves both `corner` and `position`; `corner` wins. Default: top-right.
describe("resolveActionToBanner: corner_badge keeps corner and textColor", () => {
  const conf = configurationSchema.parse({
    id: "c1",
    name: "Badge Conf",
    triggers: [{ type: "domain", match: "example.com" }],
  });
  const ctx = ctxFor("https://example.com/");
  const corners = ["top-left", "top-right", "bottom-left", "bottom-right"] as const;

  for (const corner of corners) {
    test(`corner "${corner}" is kept`, () => {
      const res = resolveActionToBanner(
        { type: "corner_badge", corner, text: "UAT", textColor: "#123456" },
        conf,
        ctx
      );
      expect(res?.banner.type).toBe("corner_banner");
      expect(res?.banner.corner).toBe(corner);
      expect(res?.banner.textColor).toBe("#123456");
      expect(res?.text).toBe("UAT");
    });

    test(`legacy position "${corner}" is kept when corner is absent`, () => {
      const res = resolveActionToBanner({ type: "badge", position: corner, text: "UAT" }, conf, ctx);
      expect(res?.banner.corner).toBe(corner);
    });
  }

  test("corner wins over position", () => {
    const res = resolveActionToBanner(
      { type: "corner_badge", corner: "bottom-left", position: "top-right", text: "X" },
      conf,
      ctx
    );
    expect(res?.banner.corner).toBe("bottom-left");
  });

  test("defaults to top-right when corner and position are missing", () => {
    const res = resolveActionToBanner({ type: "corner_badge", text: "X" }, conf, ctx);
    expect(res?.banner.corner).toBe("top-right");
  });

  test("an invalid corner value falls back to top-right", () => {
    const res = resolveActionToBanner({ type: "corner_badge", corner: "middle", text: "X" }, conf, ctx);
    expect(res?.banner.corner).toBe("top-right");
  });

  test("position 'top'/'bottom' (banner values) fall back to top-right", () => {
    const res = resolveActionToBanner({ type: "corner_badge", position: "bottom", text: "X" }, conf, ctx);
    expect(res?.banner.corner).toBe("top-right");
  });

  test("textColor defaults to #ffffff", () => {
    const res = resolveActionToBanner({ type: "corner_badge", text: "X" }, conf, ctx);
    expect(res?.banner.textColor).toBe("#ffffff");
  });
});

describe("resolveActionToBanner: top banner positionMode (top-banner spec §2)", () => {
  const conf = configurationSchema.parse({ id: "c", name: "C", triggers: [{ type: "domain", match: "x.test" }] });
  const ctx = ctxFor("https://x.test/");
  const mode = (action: Record<string, unknown>) =>
    resolveActionToBanner({ type: "banner", text: "X", ...action } as never, conf, ctx)?.banner.positionMode;

  test("defaults to push-content", () => {
    expect(mode({})).toBe("push-content");
    expect(mode({ position: "top" })).toBe("push-content");
  });
  test("explicit positionMode wins", () => {
    expect(mode({ positionMode: "fixed-overlay" })).toBe("fixed-overlay");
    expect(mode({ positionMode: "push-content", pushContent: false })).toBe("push-content");
  });
  test("legacy pushContent is read when positionMode is absent", () => {
    expect(mode({ pushContent: false })).toBe("fixed-overlay");
    expect(mode({ pushContent: true })).toBe("push-content");
  });
  test("bottom banners carry no positionMode", () => {
    expect(mode({ position: "bottom" })).toBeUndefined();
  });
  test("schema accepts and keeps the fields", () => {
    const parsed = configurationSchema.parse({
      id: "c",
      name: "C",
      triggers: [{ type: "domain", match: "x.test" }],
      actions: [{ type: "banner", positionMode: "fixed-overlay", pushContent: true }],
    });
    expect(parsed.actions[0].positionMode).toBe("fixed-overlay");
    expect(parsed.actions[0].pushContent).toBe(true);
  });
});
