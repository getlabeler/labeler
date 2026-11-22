import { describe, it, expect } from "bun:test";
import {
  matchDomainTrigger,
  evaluateTrigger,
} from "./trigger-evaluator";
import type { PageEvaluationContext } from "../context/page-context";
import { getActiveBanners } from "../pipeline/pipeline-evaluator";
import type { Configuration, Trigger } from "../../schema/configuration";

const baseContext: PageEvaluationContext = {
  hostname: "app.labeler.test",
  pathname: "/dashboard",
  search: "?env=production",
  href: "http://app.labeler.test:4100/dashboard?env=production",
  cookies: {},
  localStorage: {},
  sessionStorage: {},
};

describe("Trigger Evaluator - Domain Trigger (Exact & Regex)", () => {
  it("matches exact domain trigger", () => {
    expect(matchDomainTrigger("app.labeler.test", baseContext, "exact")).toBe(true);
    expect(matchDomainTrigger("http://app.labeler.test/", baseContext, "exact")).toBe(true);
    expect(matchDomainTrigger("other.labeler.test", baseContext, "exact")).toBe(false);
  });

  it("matches domain regular expression trigger with full match", () => {
    expect(matchDomainTrigger("^app\\.labeler\\.test$", baseContext, "regex")).toBe(true);
    expect(matchDomainTrigger(".*\\.labeler\\.test", baseContext, "regex")).toBe(true);
    expect(matchDomainTrigger("^app\\.(staging|labeler)\\.test$", baseContext, "regex")).toBe(true);
  });

  it("handles regular expressions with slash delimiters and flags", () => {
    expect(matchDomainTrigger("/^APP\\.LABELER\\.TEST$/i", baseContext, "regex")).toBe(true);
    expect(matchDomainTrigger("/^other\\.domain/", baseContext, "regex")).toBe(false);
  });

  it("rejects non-matching domain regex patterns", () => {
    expect(matchDomainTrigger("^staging\\.labeler\\.test$", baseContext, "regex")).toBe(false);
    expect(matchDomainTrigger("^google\\.com$", baseContext, "regex")).toBe(false);
  });

  it("gracefully returns false for invalid regex syntax", () => {
    expect(matchDomainTrigger("[invalid(regex", baseContext, "regex")).toBe(false);
  });

  it("evaluates trigger configuration with type domain and matchType regex", () => {
    const trigger = {
      type: "domain" as const,
      matchType: "regex" as const,
      pattern: ".*\\.labeler\\.test",
    };
    expect(evaluateTrigger(trigger, baseContext)).toBe(true);

    const nonMatching = {
      type: "domain" as const,
      matchType: "regex" as const,
      pattern: "^prod-cluster\\.corp$",
    };
    expect(evaluateTrigger(nonMatching, baseContext)).toBe(false);
  });

  it("does not mistake regex containing wildcard asterisk for simple glob wildcard", () => {
    const regexTrigger = {
      type: "domain" as const,
      matchType: "regex" as const,
      pattern: ".*\\.test",
    };
    expect(evaluateTrigger(regexTrigger, baseContext)).toBe(true);
  });
});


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
    cookies: {},
    localStorage: {},
    sessionStorage: {},
  };
}

function domain(pattern: string, matchType?: Trigger["matchType"]): Trigger {
  return { type: "domain", pattern, matchType };
}

function config(id: string, trigger: Trigger): Configuration {
  return {
    id,
    name: id,
    isActive: true,
    triggers: [trigger],
    extractions: [],
    transformations: [],
    actions: [{ type: "banner", text: id }],
  };
}

describe("domain trigger: exact match (spec 01.1)", () => {
  it("exact does not match subdomains", () => {
    expect(evaluateTrigger(domain("example.com", "exact"), ctxFromUrl("https://staging.example.com/"))).toBe(false);
  });

  it("exact is the default matchType", () => {
    expect(evaluateTrigger(domain("example.com"), ctxFromUrl("https://staging.example.com/"))).toBe(false);
    expect(evaluateTrigger(domain("example.com"), ctxFromUrl("https://example.com/"))).toBe(true);
  });

  it("first-match-wins: apex exact config listed first does not steal a subdomain page", () => {
    const configs = [
      config("Config A", domain("example.com", "exact")),
      config("Config B", domain("staging.example.com", "exact")),
    ];
    const banners = getActiveBanners(configs, ctxFromUrl("https://staging.example.com/app"));
    expect(banners.map((b) => b.labelName)).toEqual(["Config B"]);
  });

  it("exact keeps the www./bare variant for DNS names only", () => {
    expect(evaluateTrigger(domain("example.com", "exact"), ctxFromUrl("https://www.example.com/"))).toBe(true);
    expect(evaluateTrigger(domain("www.example.com", "exact"), ctxFromUrl("https://example.com/"))).toBe(true);
    expect(evaluateTrigger(domain("example.com", "exact"), ctxFromUrl("https://api.www.example.com/"))).toBe(false);
  });

  it("subdomain matchType still matches DNS subdomains", () => {
    expect(evaluateTrigger(domain("example.com", "subdomain"), ctxFromUrl("https://staging.example.com/"))).toBe(true);
  });

  it("spec scenarios: exact match, mismatch, case-insensitive", () => {
    expect(evaluateTrigger(domain("console.cloud.example.com"), ctxFromUrl("https://console.cloud.example.com/projects"))).toBe(true);
    expect(evaluateTrigger(domain("console.cloud.example.com"), ctxFromUrl("https://billing.cloud.example.com/projects"))).toBe(false);
    expect(evaluateTrigger(domain("portal.dev.net"), ctxFromUrl("https://PORTAL.DEV.NET/index.html"))).toBe(true);
  });
});

describe("domain trigger: IPv4", () => {
  it("'10.0.0.5' matches http://10.0.0.5", () => {
    expect(evaluateTrigger(domain("10.0.0.5"), ctxFromUrl("http://10.0.0.5/"))).toBe(true);
  });

  it("'10.0.0.5' matches http://10.0.0.5:8080 (port ignored when not in pattern)", () => {
    expect(evaluateTrigger(domain("10.0.0.5"), ctxFromUrl("http://10.0.0.5:8080/"))).toBe(true);
  });

  it("'10.0.0.5' does not match a different IP", () => {
    expect(evaluateTrigger(domain("10.0.0.5"), ctxFromUrl("http://10.0.0.50/"))).toBe(false);
    expect(evaluateTrigger(domain("10.0.0.5"), ctxFromUrl("http://110.0.0.5/"))).toBe(false);
  });

  it("'10.0.0.5:8080' matches http://10.0.0.5:8080", () => {
    expect(evaluateTrigger(domain("10.0.0.5:8080"), ctxFromUrl("http://10.0.0.5:8080/"))).toBe(true);
  });

  it("'10.0.0.5:8080' does not match http://10.0.0.5:9090", () => {
    expect(evaluateTrigger(domain("10.0.0.5:8080"), ctxFromUrl("http://10.0.0.5:9090/"))).toBe(false);
  });

  it("'10.0.0.5:8080' does not match http://10.0.0.5 (default port)", () => {
    expect(evaluateTrigger(domain("10.0.0.5:8080"), ctxFromUrl("http://10.0.0.5/"))).toBe(false);
  });

  it("pattern with protocol, port and path: 'http://10.0.0.5:8080/admin'", () => {
    expect(evaluateTrigger(domain("http://10.0.0.5:8080/admin"), ctxFromUrl("http://10.0.0.5:8080/x"))).toBe(true);
    expect(evaluateTrigger(domain("http://10.0.0.5:8080/admin"), ctxFromUrl("http://10.0.0.5:9090/x"))).toBe(false);
  });

  it("subdomain matchType: '0.0.5' must not match 10.0.0.5 (IPs have no subdomains)", () => {
    expect(evaluateTrigger(domain("0.0.5", "subdomain"), ctxFromUrl("http://10.0.0.5/"))).toBe(false);
  });

  it("subdomain matchType: '0.5' must not match 10.0.0.5", () => {
    expect(evaluateTrigger(domain("0.5", "subdomain"), ctxFromUrl("http://10.0.0.5/"))).toBe(false);
  });

  it("subdomain matchType: full IP still matches itself", () => {
    expect(evaluateTrigger(domain("10.0.0.5", "subdomain"), ctxFromUrl("http://10.0.0.5:8080/"))).toBe(true);
  });

  it("no www. variant logic for IPs", () => {
    expect(evaluateTrigger(domain("www.10.0.0.5"), ctxFromUrl("http://10.0.0.5/"))).toBe(false);
    expect(evaluateTrigger(domain("www.10.0.0.5", "subdomain"), ctxFromUrl("http://10.0.0.5/"))).toBe(false);
  });
});

describe("domain trigger: IPv6", () => {
  it("'[::1]' matches http://[::1]/", () => {
    expect(evaluateTrigger(domain("[::1]"), ctxFromUrl("http://[::1]/"))).toBe(true);
  });

  it("unbracketed '::1' matches http://[::1]/", () => {
    expect(evaluateTrigger(domain("::1"), ctxFromUrl("http://[::1]/"))).toBe(true);
  });

  it("'[::1]' matches http://[::1]:3000/ (port ignored when not in pattern)", () => {
    expect(evaluateTrigger(domain("[::1]"), ctxFromUrl("http://[::1]:3000/"))).toBe(true);
  });

  it("'[::1]:3000' matches http://[::1]:3000/ only", () => {
    expect(evaluateTrigger(domain("[::1]:3000"), ctxFromUrl("http://[::1]:3000/"))).toBe(true);
    expect(evaluateTrigger(domain("[::1]:3000"), ctxFromUrl("http://[::1]:4000/"))).toBe(false);
  });

  it("'::1' does not match a different IPv6 address", () => {
    expect(evaluateTrigger(domain("::1"), ctxFromUrl("http://[::2]/"))).toBe(false);
  });

  it("full IPv6 address matches case-insensitively", () => {
    expect(evaluateTrigger(domain("[FE80::1]:8443"), ctxFromUrl("https://[fe80::1]:8443/"))).toBe(true);
  });

  it("subdomain matchType does not suffix-match IPv6", () => {
    expect(evaluateTrigger(domain("1", "subdomain"), ctxFromUrl("http://[::1]/"))).toBe(false);
  });
});

describe("domain trigger: localhost with port", () => {
  it("'localhost' matches http://localhost:3000", () => {
    expect(evaluateTrigger(domain("localhost"), ctxFromUrl("http://localhost:3000/"))).toBe(true);
  });

  it("'localhost:3000' matches http://localhost:3000 but not :3001", () => {
    expect(evaluateTrigger(domain("localhost:3000"), ctxFromUrl("http://localhost:3000/"))).toBe(true);
    expect(evaluateTrigger(domain("localhost:3000"), ctxFromUrl("http://localhost:3001/"))).toBe(false);
  });

  it("'app.localhost' subdomain of 'localhost' with port in pattern", () => {
    expect(evaluateTrigger(domain("localhost:3000", "subdomain"), ctxFromUrl("http://app.localhost:3000/"))).toBe(true);
    expect(evaluateTrigger(domain("localhost:3000", "subdomain"), ctxFromUrl("http://app.localhost:3001/"))).toBe(false);
  });

  it("legacy context without port field still matches host-only patterns", () => {
    const legacy: PageEvaluationContext = {
      hostname: "localhost",
      pathname: "/",
      search: "",
      cookies: {},
      localStorage: {},
      sessionStorage: {},
    };
    expect(evaluateTrigger(domain("localhost"), legacy)).toBe(true);
  });
});

describe("wildcard trigger: IP and port", () => {
  const wildcard = (pattern: string): Trigger => ({ type: "wildcard", pattern });

  it("'10.0.0.*' matches 10.0.0.5 and 10.0.0.5:8080", () => {
    expect(evaluateTrigger(wildcard("10.0.0.*"), ctxFromUrl("http://10.0.0.5/"))).toBe(true);
    expect(evaluateTrigger(wildcard("10.0.0.*"), ctxFromUrl("http://10.0.0.5:8080/"))).toBe(true);
  });

  it("'10.0.0.*:8080' matches only port 8080", () => {
    expect(evaluateTrigger(wildcard("10.0.0.*:8080"), ctxFromUrl("http://10.0.0.5:8080/"))).toBe(true);
    expect(evaluateTrigger(wildcard("10.0.0.*:8080"), ctxFromUrl("http://10.0.0.5:9090/"))).toBe(false);
  });

  it("'*.0.0.5' style patterns do not match unrelated IPs", () => {
    expect(evaluateTrigger(wildcard("*.0.0.5"), ctxFromUrl("http://10.0.0.6/"))).toBe(false);
  });

  it("'localhost:*' matches any localhost port", () => {
    expect(evaluateTrigger(wildcard("localhost:*"), ctxFromUrl("http://localhost:3000/"))).toBe(true);
  });
});
