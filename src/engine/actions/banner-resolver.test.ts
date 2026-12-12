import { describe, expect, test } from "bun:test";
import { interpolateString, resolveActionToBanner } from "./banner-resolver";
import { getActiveBanners } from "../pipeline/pipeline-evaluator";
import { executeExtractions } from "../extractions/extraction-evaluator";
import type { PageEvaluationContext } from "../context/page-context";
import { recordPageData } from "../context/page-context";
import { configurationSchema } from "../../schema/configuration";

function ctxFor(
  url: string,
  variables?: Record<string, string | undefined>
): PageEvaluationContext {
  const u = new URL(url);
  return {
    hostname: u.hostname,
    port: u.port,
    pathname: u.pathname,
    search: u.search,
    href: u.href,
    data: recordPageData({ cookies: { env: "cookie-prod" }, localStorage: { env: "ls-prod" } }),
    ...(variables ? { variables } : {}),
  };
}

// specs/04-action/spec.md §1.4: strict {{$VAR}} interpolation only; no implicit template reads.
describe("interpolateString: strict {{$VAR}} only (no implicit template reads)", () => {
  test("interpolates declared {{$NAME}} variables (with optional whitespace inside braces)", () => {
    const ctx = ctxFor("https://example.com/?env=prod", { env: "staging", REGION: "eu-west" });
    expect(interpolateString("{{$env}} / {{ $REGION }}", ctx)).toBe("staging / eu-west");
  });

  test("declared variable = undefined renders '' and never falls back to query param", () => {
    const ctx = ctxFor("http://10.0.0.5:8080/?env=prod", { env: undefined });
    expect(interpolateString("ENV: {{$env}}", ctx)).toBe("ENV: ");
  });

  test("declared variable = '' (empty) renders empty", () => {
    const ctx = ctxFor("http://10.0.0.5:8080/?env=prod", { env: "" });
    expect(interpolateString("[{{$env}}]", ctx)).toBe("[]");
  });

  test("undeclared {{$MISSING}} renders '' (never 'undefined' and never reads query)", () => {
    const ctx = ctxFor("http://10.0.0.5:8080/?env=prod", { OTHER: "x" });
    expect(interpolateString("{{$env}}", ctx)).toBe("");
    expect(interpolateString("{{$MISSING}}", ctx)).toBe("");
  });

  test("implicit template tokens ({{hostname}}, {{path}}, {{env}}, {{cookie.env}}, {{localStorage.env}}) are NEVER read", () => {
    const ctx = ctxFor("https://app.example.com/admin?env=prod&tenant=acme");
    expect(interpolateString("{{hostname}}", ctx)).toBe("{{hostname}}");
    expect(interpolateString("{{path}}", ctx)).toBe("{{path}}");
    expect(interpolateString("{{env}}", ctx)).toBe("{{env}}");
    expect(interpolateString("{{environment}}", ctx)).toBe("{{environment}}");
    expect(interpolateString("{{tenant}}", ctx)).toBe("{{tenant}}");
    expect(interpolateString("{{cookie.env}}", ctx)).toBe("{{cookie.env}}");
    expect(interpolateString("{{localStorage.env}}", ctx)).toBe("{{localStorage.env}}");
    expect(interpolateString("$env", ctx)).toBe("$env");
  });
});

describe("pipeline: extraction yielding undefined is not filled from the URL", () => {
  function reproConfig() {
    return configurationSchema.parse({
      id: "c1",
      name: "Repro",
      triggers: [{ type: "regex", pattern: ".*" }],
      extractions: [{ type: "subdomain", index: 1, targetVariable: "env" }],
      actions: [{ type: "banner", text: "{{$env}}" }],
    });
  }

  test("subdomain on example.com -> env undefined; '{{$env}}' with ?env=prod renders ''", () => {
    const ctx = ctxFor("https://example.com/?env=prod");
    const vars = executeExtractions(reproConfig().extractions ?? [], ctx);
    expect("env" in vars).toBe(true);
    expect(vars.env).toBeUndefined();

    const banners = getActiveBanners([reproConfig()], ctx);
    expect(banners).toHaveLength(1);
    expect(banners[0].text).toBe("");
  });

  test("IP host with port: missing query extraction into 'env' does not leak ?env=prod", () => {
    const conf = configurationSchema.parse({
      id: "c2",
      name: "Repro IP",
      triggers: [{ type: "regex", pattern: ".*" }],
      extractions: [{ type: "query", key: "stage", targetVariable: "env" }],
      actions: [{ type: "banner", text: "ENV: {{$env}}" }],
    });
    const ctx = ctxFor("http://10.0.0.5:8080/?env=prod");
    const vars = executeExtractions(conf.extractions ?? [], ctx);
    expect("env" in vars).toBe(true);
    expect(vars.env).toBeUndefined();

    const banners = getActiveBanners([conf], ctx);
    expect(banners).toHaveLength(1);
    expect(banners[0].text).toBe("ENV: ");
  });
});

describe("resolveActionToBanner: corner-badge", () => {
  const conf = configurationSchema.parse({
    id: "c1",
    name: "Badge Conf",
    triggers: [{ type: "host", pattern: "example.com" }],
  });
  const ctx = ctxFor("https://example.com/");
  const corners = ["top-left", "top-right", "bottom-left", "bottom-right"] as const;

  for (const corner of corners) {
    test(`corner "${corner}" is kept`, () => {
      const res = resolveActionToBanner(
        {
          type: "corner-badge",
          corner,
          text: "UAT",
          textColor: "#123456",
          textFont: "monospace",
          textSize: 15,
          opacity: 0.85,
        },
        conf,
        ctx
      );
      expect(res?.banner.type).toBe("corner_banner");
      expect(res?.banner.corner).toBe(corner);
      expect(res?.banner.textColor).toBe("#123456");
      expect(res?.banner.textFont).toBe("monospace");
      expect(res?.banner.textSize).toBe("15px");
      expect(res?.banner.opacity).toBe(0.85);
      expect(res?.text).toBe("UAT");
    });
  }

  test("defaults apply from ACTION_DEFAULTS['corner-badge'] (#2e7d32, 12px, top-right)", () => {
    const res = resolveActionToBanner({ type: "corner-badge", text: "X" }, conf, ctx);
    expect(res?.banner).toMatchObject({
      type: "corner_banner",
      corner: "top-right",
      color: "#2e7d32",
      textColor: "#ffffff",
      opacity: 1,
      textFont: "sans-serif",
      textSize: "12px",
    });
  });

  test("an invalid runtime corner value falls back to top-right", () => {
    const res = resolveActionToBanner(
      { type: "corner-badge", corner: "middle" as "top-right", text: "X" },
      conf,
      ctx
    );
    expect(res?.banner.corner).toBe("top-right");
  });
});

describe("resolveActionToBanner: banner (positionMode, height, textSize)", () => {
  const conf = configurationSchema.parse({ id: "c", name: "C", triggers: [{ type: "host", pattern: "x.test" }] });
  const ctx = ctxFor("https://x.test/");

  test("defaults to push-content, 14px textSize, #dc2626 color, sans-serif font", () => {
    const res = resolveActionToBanner({ type: "banner", text: "X" }, conf, ctx);
    expect(res?.banner).toMatchObject({
      type: "top_banner",
      positionMode: "push-content",
      color: "#dc2626",
      textColor: "#ffffff",
      opacity: 1,
      textFont: "sans-serif",
      textSize: "14px",
    });
    expect(res?.banner.height).toBeUndefined();
  });

  test("wires custom banner.textSize and numeric height as px strings", () => {
    const res = resolveActionToBanner(
      { type: "banner", position: "top", positionMode: "fixed-overlay", text: "PROD", textSize: 18, height: 42 },
      conf,
      ctx
    );
    expect(res?.banner.textSize).toBe("18px");
    expect(res?.banner.height).toBe("42px");
    expect(res?.banner.positionMode).toBe("fixed-overlay");
  });

  test("bottom banners carry no positionMode and wire textSize", () => {
    const res = resolveActionToBanner({ type: "banner", position: "bottom", text: "B", textSize: 16 }, conf, ctx);
    expect(res?.banner.type).toBe("bottom_banner");
    expect(res?.banner.positionMode).toBeUndefined();
    expect(res?.banner.textSize).toBe("16px");
  });
});

describe("resolveActionToBanner: page-border (style, width, defaults)", () => {
  const conf = configurationSchema.parse({ id: "c", name: "C", triggers: [{ type: "host", pattern: "x.test" }] });
  const ctx = ctxFor("https://x.test/");

  test("defaults apply from ACTION_DEFAULTS['page-border'] (solid, 4px, #dc2626)", () => {
    const res = resolveActionToBanner({ type: "page-border" }, conf, ctx);
    expect(res?.banner).toMatchObject({
      type: "page_border",
      color: "#dc2626",
      bannerSize: "4px",
      borderStyle: "solid",
      opacity: 1,
      pulse: false,
      pulseDuration: 3,
      flash: false,
    });
  });

  test("wires style ('dashed' / 'double') and numeric width", () => {
    const dashed = resolveActionToBanner({ type: "page-border", style: "dashed", width: 6 }, conf, ctx);
    expect(dashed?.banner.borderStyle).toBe("dashed");
    expect(dashed?.banner.bannerSize).toBe("6px");

    const dbl = resolveActionToBanner({ type: "page-border", style: "double", width: 8, pulse: true, pulseDuration: 2 }, conf, ctx);
    expect(dbl?.banner.borderStyle).toBe("double");
    expect(dbl?.banner.bannerSize).toBe("8px");
    expect(dbl?.banner.pulse).toBe(true);
    expect(dbl?.banner.pulseDuration).toBe(2);
  });

  test("browser-tab returns null from resolveActionToBanner", () => {
    expect(resolveActionToBanner({ type: "browser-tab", text: "[PROD]" }, conf, ctx)).toBeNull();
  });
});
