import { describe, it, expect } from "bun:test";
import {
  matchHostTrigger,
  matchRegexTrigger,
  evaluateTrigger,
} from "./trigger-evaluator";
import type { PageEvaluationContext } from "../context/page-context";
import { getActiveBanners } from "../pipeline/pipeline-evaluator";
import type { Configuration, Trigger } from "../../schema/configuration";

const baseContext: PageEvaluationContext = {
  hostname: "app.labeler.test",
  port: "4100",
  pathname: "/dashboard",
  search: "?env=production",
  href: "http://app.labeler.test:4100/dashboard?env=production",
};

/**
 * Builds a PageEvaluationContext from a URL the same way the browser exposes
 * window.location (hostname excludes the port; IPv6 hostnames keep brackets).
 */
function ctxFromUrl(href: string): PageEvaluationContext {
  const u = new URL(href);
  return {
    hostname: u.hostname,
    port: u.port,
    pathname: u.pathname,
    search: u.search,
    href: u.href,
  };
}

function hostTrigger(pattern: string, includeSubdomains?: boolean): Trigger {
  return includeSubdomains === undefined
    ? { type: "host", pattern }
    : { type: "host", pattern, includeSubdomains };
}

function config(id: string, trigger: Trigger): Configuration {
  return {
    id,
    name: id,
    enabled: true,
    triggers: [trigger],
    extractions: [],
    transformations: [],
    actions: [{ type: "banner", text: id }],
  };
}

describe("Trigger Evaluator - Host Trigger (Exact, Subdomains, Wildcards)", () => {
  it("matches exact host trigger and strips optional protocol/path", () => {
    expect(matchHostTrigger("app.labeler.test", baseContext)).toBe(true);
    expect(matchHostTrigger("http://app.labeler.test/", baseContext)).toBe(true);
    expect(matchHostTrigger("other.labeler.test", baseContext)).toBe(false);
  });

  it("exact does not match subdomains by default", () => {
    expect(evaluateTrigger(hostTrigger("example.com"), ctxFromUrl("https://staging.example.com/"))).toBe(false);
    expect(evaluateTrigger(hostTrigger("example.com"), ctxFromUrl("https://example.com/"))).toBe(true);
  });

  it("first-match-wins: apex exact config listed first does not steal a subdomain page", () => {
    const configs = [
      config("Config A", hostTrigger("example.com")),
      config("Config B", hostTrigger("staging.example.com")),
    ];
    const banners = getActiveBanners(configs, ctxFromUrl("https://staging.example.com/app"));
    expect(banners.map((b) => b.labelName)).toEqual(["Config B"]);
  });

  it("exact keeps the www./bare variant for DNS names only", () => {
    expect(evaluateTrigger(hostTrigger("example.com"), ctxFromUrl("https://www.example.com/"))).toBe(true);
    expect(evaluateTrigger(hostTrigger("www.example.com"), ctxFromUrl("https://example.com/"))).toBe(true);
    expect(evaluateTrigger(hostTrigger("example.com"), ctxFromUrl("https://api.www.example.com/"))).toBe(false);
  });

  it("includeSubdomains: true matches apex and all subdomains", () => {
    const t = hostTrigger("example.com", true);
    expect(evaluateTrigger(t, ctxFromUrl("https://example.com/"))).toBe(true);
    expect(evaluateTrigger(t, ctxFromUrl("https://staging.example.com/"))).toBe(true);
    expect(evaluateTrigger(t, ctxFromUrl("https://a.b.example.com/"))).toBe(true);
    expect(evaluateTrigger(t, ctxFromUrl("https://notexample.com/"))).toBe(false);
  });

  it("matches wildcard * globs for subdomains and prefixes", () => {
    expect(evaluateTrigger(hostTrigger("*.example.com"), ctxFromUrl("https://dev.example.com/"))).toBe(true);
    expect(evaluateTrigger(hostTrigger("*.example.com"), ctxFromUrl("https://a.b.example.com/"))).toBe(true);
    expect(evaluateTrigger(hostTrigger("*.example.com"), ctxFromUrl("https://example.com/"))).toBe(false);
    expect(evaluateTrigger(hostTrigger("pr-*.preview.io"), ctxFromUrl("https://pr-102.preview.io/"))).toBe(true);
    expect(evaluateTrigger(hostTrigger("pr-*.preview.io"), ctxFromUrl("https://other-102.preview.io/"))).toBe(false);
  });

  it("spec scenarios: exact match, mismatch, always case-insensitive", () => {
    expect(evaluateTrigger(hostTrigger("console.cloud.example.com"), ctxFromUrl("https://console.cloud.example.com/projects"))).toBe(true);
    expect(evaluateTrigger(hostTrigger("console.cloud.example.com"), ctxFromUrl("https://billing.cloud.example.com/projects"))).toBe(false);
    expect(evaluateTrigger(hostTrigger("portal.dev.net"), ctxFromUrl("https://PORTAL.DEV.NET/index.html"))).toBe(true);
    expect(evaluateTrigger(hostTrigger("PORTAL.DEV.NET"), ctxFromUrl("https://portal.dev.net/index.html"))).toBe(true);
  });
});

describe("Trigger Evaluator - Regex Trigger (target: url | host | path)", () => {
  it("defaults target to 'url' (matches href only, never falls back to pathname)", () => {
    const t: Trigger = { type: "regex", pattern: "^/dashboard" };
    expect(evaluateTrigger(t, baseContext)).toBe(false);

    const fullUrl: Trigger = { type: "regex", pattern: "^http://app\\.labeler\\.test:4100/dashboard\\?env=production$" };
    expect(evaluateTrigger(fullUrl, baseContext)).toBe(true);
  });

  it("matches target 'host' strictly against hostname", () => {
    expect(matchRegexTrigger("^app\\.labeler\\.test$", baseContext, "host")).toBe(true);
    expect(matchRegexTrigger(".*\\.labeler\\.test$", baseContext, "host")).toBe(true);
    expect(matchRegexTrigger("^app\\.(staging|labeler)\\.test$", baseContext, "host")).toBe(true);
    expect(matchRegexTrigger("/dashboard", baseContext, "host")).toBe(false);
    expect(
      evaluateTrigger({ type: "regex", target: "host", pattern: "^prod-cluster\\.corp$" }, baseContext)
    ).toBe(false);
  });

  it("matches target 'path' strictly against pathname", () => {
    const pathTrigger: Trigger = { type: "regex", target: "path", pattern: "^/dashboard$" };
    expect(evaluateTrigger(pathTrigger, baseContext)).toBe(true);
    expect(evaluateTrigger({ type: "regex", target: "path", pattern: "app\\.labeler\\.test" }, baseContext)).toBe(false);
  });

  it("respects caseSensitive (default false)", () => {
    expect(evaluateTrigger({ type: "regex", target: "path", pattern: "^/DASHBOARD$" }, baseContext)).toBe(true);
    expect(
      evaluateTrigger({ type: "regex", target: "path", pattern: "^/DASHBOARD$", caseSensitive: true }, baseContext)
    ).toBe(false);
    expect(
      evaluateTrigger({ type: "regex", target: "path", pattern: "^/dashboard$", caseSensitive: true }, baseContext)
    ).toBe(true);
  });

  it("gracefully returns false for invalid regex syntax", () => {
    expect(matchRegexTrigger("[invalid(regex", baseContext, "url")).toBe(false);
  });

  it("Bug 10: evaluateTrigger does not trim trailing escaped whitespace from regex trigger patterns", () => {
    expect(
      evaluateTrigger(
        { type: "regex", target: "url", pattern: "example\\.com/a\\ " },
        { href: "https://example.com/a b", hostname: "example.com", pathname: "/a b", search: "" }
      )
    ).toBe(true);
  });
});

describe("host trigger: IPv4", () => {
  it("'10.0.0.5' matches http://10.0.0.5", () => {
    expect(evaluateTrigger(hostTrigger("10.0.0.5"), ctxFromUrl("http://10.0.0.5/"))).toBe(true);
  });

  it("'10.0.0.5' matches http://10.0.0.5:8080 (port ignored when not in pattern)", () => {
    expect(evaluateTrigger(hostTrigger("10.0.0.5"), ctxFromUrl("http://10.0.0.5:8080/"))).toBe(true);
  });

  it("'10.0.0.5' does not match a different IP", () => {
    expect(evaluateTrigger(hostTrigger("10.0.0.5"), ctxFromUrl("http://10.0.0.50/"))).toBe(false);
    expect(evaluateTrigger(hostTrigger("10.0.0.5"), ctxFromUrl("http://110.0.0.5/"))).toBe(false);
  });

  it("'10.0.0.5:8080' matches http://10.0.0.5:8080", () => {
    expect(evaluateTrigger(hostTrigger("10.0.0.5:8080"), ctxFromUrl("http://10.0.0.5:8080/"))).toBe(true);
  });

  it("'10.0.0.5:8080' does not match http://10.0.0.5:9090", () => {
    expect(evaluateTrigger(hostTrigger("10.0.0.5:8080"), ctxFromUrl("http://10.0.0.5:9090/"))).toBe(false);
  });

  it("'10.0.0.5:8080' does not match http://10.0.0.5 (default port)", () => {
    expect(evaluateTrigger(hostTrigger("10.0.0.5:8080"), ctxFromUrl("http://10.0.0.5/"))).toBe(false);
  });

  it("pattern with protocol, port and path: 'http://10.0.0.5:8080/admin'", () => {
    expect(evaluateTrigger(hostTrigger("http://10.0.0.5:8080/admin"), ctxFromUrl("http://10.0.0.5:8080/x"))).toBe(true);
    expect(evaluateTrigger(hostTrigger("http://10.0.0.5:8080/admin"), ctxFromUrl("http://10.0.0.5:9090/x"))).toBe(false);
  });

  it("includeSubdomains: '0.0.5' must not match 10.0.0.5 (IPs have no subdomains)", () => {
    expect(evaluateTrigger(hostTrigger("0.0.5", true), ctxFromUrl("http://10.0.0.5/"))).toBe(false);
    expect(evaluateTrigger(hostTrigger("0.5", true), ctxFromUrl("http://10.0.0.5/"))).toBe(false);
    expect(evaluateTrigger(hostTrigger("10.0.0.5", true), ctxFromUrl("http://10.0.0.5:8080/"))).toBe(true);
  });

  it("no www. variant logic for IPs", () => {
    expect(evaluateTrigger(hostTrigger("www.10.0.0.5"), ctxFromUrl("http://10.0.0.5/"))).toBe(false);
    expect(evaluateTrigger(hostTrigger("www.10.0.0.5", true), ctxFromUrl("http://10.0.0.5/"))).toBe(false);
  });
});

describe("host trigger: IPv6", () => {
  it("'[::1]' matches http://[::1]/", () => {
    expect(evaluateTrigger(hostTrigger("[::1]"), ctxFromUrl("http://[::1]/"))).toBe(true);
  });

  it("unbracketed '::1' matches http://[::1]/", () => {
    expect(evaluateTrigger(hostTrigger("::1"), ctxFromUrl("http://[::1]/"))).toBe(true);
  });

  it("'[::1]' matches http://[::1]:3000/ (port ignored when not in pattern)", () => {
    expect(evaluateTrigger(hostTrigger("[::1]"), ctxFromUrl("http://[::1]:3000/"))).toBe(true);
  });

  it("'[::1]:3000' matches http://[::1]:3000/ only", () => {
    expect(evaluateTrigger(hostTrigger("[::1]:3000"), ctxFromUrl("http://[::1]:3000/"))).toBe(true);
    expect(evaluateTrigger(hostTrigger("[::1]:3000"), ctxFromUrl("http://[::1]:4000/"))).toBe(false);
  });

  it("'::1' does not match a different IPv6 address", () => {
    expect(evaluateTrigger(hostTrigger("::1"), ctxFromUrl("http://[::2]/"))).toBe(false);
  });

  it("full IPv6 address matches case-insensitively", () => {
    expect(evaluateTrigger(hostTrigger("[FE80::1]:8443"), ctxFromUrl("https://[fe80::1]:8443/"))).toBe(true);
  });

  it("includeSubdomains does not suffix-match IPv6", () => {
    expect(evaluateTrigger(hostTrigger("1", true), ctxFromUrl("http://[::1]/"))).toBe(false);
  });
});

describe("host trigger: localhost and wildcard ports", () => {
  it("'localhost' matches http://localhost:3000", () => {
    expect(evaluateTrigger(hostTrigger("localhost"), ctxFromUrl("http://localhost:3000/"))).toBe(true);
  });

  it("'localhost:3000' matches http://localhost:3000 but not :3001", () => {
    expect(evaluateTrigger(hostTrigger("localhost:3000"), ctxFromUrl("http://localhost:3000/"))).toBe(true);
    expect(evaluateTrigger(hostTrigger("localhost:3000"), ctxFromUrl("http://localhost:3001/"))).toBe(false);
  });

  it("'app.localhost' subdomain of 'localhost' with port in pattern", () => {
    expect(evaluateTrigger(hostTrigger("localhost:3000", true), ctxFromUrl("http://app.localhost:3000/"))).toBe(true);
    expect(evaluateTrigger(hostTrigger("localhost:3000", true), ctxFromUrl("http://app.localhost:3001/"))).toBe(false);
  });

  it("context without port field still matches host-only patterns", () => {
    const minimal: PageEvaluationContext = {
      hostname: "localhost",
      pathname: "/",
      search: "",
    };
    expect(evaluateTrigger(hostTrigger("localhost"), minimal)).toBe(true);
  });

  it("'10.0.0.*' matches 10.0.0.5 and 10.0.0.5:8080", () => {
    expect(evaluateTrigger(hostTrigger("10.0.0.*"), ctxFromUrl("http://10.0.0.5/"))).toBe(true);
    expect(evaluateTrigger(hostTrigger("10.0.0.*"), ctxFromUrl("http://10.0.0.5:8080/"))).toBe(true);
  });

  it("'10.0.0.*:8080' matches only port 8080", () => {
    expect(evaluateTrigger(hostTrigger("10.0.0.*:8080"), ctxFromUrl("http://10.0.0.5:8080/"))).toBe(true);
    expect(evaluateTrigger(hostTrigger("10.0.0.*:8080"), ctxFromUrl("http://10.0.0.5:9090/"))).toBe(false);
  });

  it("'*.0.0.5' style patterns do not match unrelated IPs", () => {
    expect(evaluateTrigger(hostTrigger("*.0.0.5"), ctxFromUrl("http://10.0.0.6/"))).toBe(false);
  });

  it("'localhost:*' matches any localhost port", () => {
    expect(evaluateTrigger(hostTrigger("localhost:*"), ctxFromUrl("http://localhost:3000/"))).toBe(true);
  });
});
