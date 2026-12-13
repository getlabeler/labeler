import { describe, it, expect } from "bun:test";
import {
  deconstructDomain,
  extractHostname,
  extractDomainPart,
  extractSubdomain,
  executeExtractions,
} from "./index";
import {
  extractionSchema,
  configurationSchema,
  type Configuration,
} from "../../schema/configuration";
import { getActiveBanners } from "../pipeline";
import type { PageEvaluationContext } from "../context/page-context";

describe("Domain & Subdomain Extraction Engine (Spec 02.1)", () => {
  describe("Host Deconstruction & PSL Awareness", () => {
    it("extracts tld, domain, and subdomains from standard hierarchy", () => {
      const url = "https://sub2.sub1.example.com/app";

      expect(extractDomainPart(url, { part: "tld" })).toBe("com");
      expect(extractDomainPart(url, { part: "domain" })).toBe("example");
      expect(extractSubdomain(url)).toBe("sub1");
      expect(extractSubdomain(url, { index: 1 })).toBe("sub1");
      expect(extractSubdomain(url, { index: 2 })).toBe("sub2");
    });

    it("extracts index 3 from three-tier subdomain hierarchy", () => {
      const url = "https://sub3.sub2.sub1.example.com/app";
      expect(extractSubdomain(url, { index: 3 })).toBe("sub3");
    });

    it("accurately resolves multi-part public suffixes using Public Suffix List (co.uk)", () => {
      const url = "https://sub1.company.co.uk/portal";

      expect(extractDomainPart(url, { part: "tld" })).toBe("co.uk");
      expect(extractDomainPart(url, { part: "domain" })).toBe("company");
      expect(extractSubdomain(url, { index: 1 })).toBe("sub1");
    });

    it("accurately resolves other multi-part public suffixes (com.au)", () => {
      const url = "https://service.tenant.app.com.au/login";

      expect(extractDomainPart(url, { part: "tld" })).toBe("com.au");
      expect(extractDomainPart(url, { part: "domain" })).toBe("app");
      expect(extractSubdomain(url, { index: 1 })).toBe("tenant");
      expect(extractSubdomain(url, { index: 2 })).toBe("service");
    });
  });

  describe("Dynamic Subdomain Integer Indexing", () => {
    const url = "https://beta.eu-west.corp.internal.example.org:8443/home";

    it("indexes subdomains right-to-left relative to domain", () => {
      expect(extractSubdomain(url, { index: 1 })).toBe("internal");
      expect(extractSubdomain(url, { index: 2 })).toBe("corp");
      expect(extractSubdomain(url, { index: 3 })).toBe("eu-west");
      expect(extractSubdomain(url, { index: 4 })).toBe("beta");
    });

    it("returns undefined for non-positive or out-of-range index", () => {
      expect(extractSubdomain(url, { index: 0 })).toBeUndefined();
      expect(extractSubdomain(url, { index: -1 })).toBeUndefined();
      expect(extractSubdomain(url, { index: 5 })).toBeUndefined();
    });
  });

  describe("Missing Subdomains & Default Values", () => {
    const ctx: PageEvaluationContext = {
      hostname: "example.com",
      pathname: "/welcome",
      search: "",
      href: "https://example.com/welcome",
    };

    it("leaves variable undefined when requested subdomain does not exist and no defaultValue is provided", () => {
      const vars = executeExtractions([{ type: "subdomain", index: 1, targetVariable: "ENV" }], ctx);
      expect(vars.ENV).toBeUndefined();
    });

    it("assigns defaultValue when requested subdomain does not exist and defaultValue is provided", () => {
      const vars = executeExtractions(
        [{ type: "subdomain", index: 1, targetVariable: "ENV", defaultValue: "production" }],
        ctx
      );
      expect(vars.ENV).toBe("production");
    });

    it("handles out-of-range subdomain index with defaultValue", () => {
      const vars = executeExtractions(
        [{ type: "subdomain", index: 5, targetVariable: "SHARD", defaultValue: "shard-0" }],
        { hostname: "app.example.com", pathname: "/", search: "", href: "https://app.example.com" }
      );
      expect(vars.SHARD).toBe("shard-0");
    });
  });

  describe("Port Isolation & Case Normalization", () => {
    it("extractHostname properly extracts host and strips ports, protocols, and paths", () => {
      expect(extractHostname("https://foo.bar.com:8080/path?q=1#frag")).toBe("foo.bar.com");
      expect(extractHostname("localhost:3000")).toBe("localhost");
      expect(extractHostname("")).toBe("");
    });

    it("deconstructDomain provides parsed components", () => {
      const res = deconstructDomain("https://beta.dev.example.co.uk:443/app");
      expect(res.tld).toBe("co.uk");
      expect(res.domain).toBe("example");
      expect(res.subdomains).toEqual(["dev", "beta"]);
    });

    it("strips port numbers prior to domain evaluation", () => {
      const url = "https://staging.acme.net:3000/dashboard";

      expect(extractDomainPart(url, { part: "domain" })).toBe("acme");
      expect(extractSubdomain(url, { index: 1 })).toBe("staging");
    });

    it("normalizes mixed-case hostnames to lowercase", () => {
      const url = "HTTPS://Dev-App.EXAMPLE.CO.UK:8080/Path?Query=1";

      expect(extractDomainPart(url, { part: "tld" })).toBe("co.uk");
      expect(extractDomainPart(url, { part: "domain" })).toBe("example");
      expect(extractSubdomain(url, { index: 1 })).toBe("dev-app");
    });
  });

  describe("Schema Validation", () => {
    it("validates compliant domain and subdomain extraction schemas", () => {
      const validDomain = extractionSchema.parse({
        type: "domain",
        part: "tld",
        targetVariable: "SITE_TLD",
      });
      expect(validDomain.type).toBe("domain");
      expect(validDomain.targetVariable).toBe("SITE_TLD");

      const validSub = extractionSchema.parse({
        type: "subdomain",
        index: 4,
        targetVariable: "SHARD_ID",
        defaultValue: "shard-0",
      });
      expect(validSub.type).toBe("subdomain");
      if (validSub.type === "subdomain") expect(validSub.index).toBe(4);
    });

    it("rejects targetVariable violating naming regex ^[a-zA-Z][a-zA-Z0-9_]*$", () => {
      expect(() =>
        extractionSchema.parse({ type: "domain", part: "domain", targetVariable: "123_invalid" })
      ).toThrow();
      expect(() =>
        extractionSchema.parse({ type: "domain", part: "domain", targetVariable: "$INVALID_WITH_PREFIX" })
      ).toThrow();
    });

    it("rejects subdomain when index is less than 1", () => {
      expect(() =>
        extractionSchema.parse({ type: "subdomain", index: 0, targetVariable: "SUB_N" })
      ).toThrow();
    });

    it("validates full configuration with domain and subdomain extractions", () => {
      const config: Configuration = configurationSchema.parse({
        id: "cfg-domain-test",
        name: "Multi-Tenant App",
        enabled: true,
        triggers: [{ type: "host", pattern: "example.co.uk", includeSubdomains: true }],
        extractions: [
          { type: "domain", part: "tld", targetVariable: "SITE_TLD" },
          { type: "domain", part: "domain", targetVariable: "COMPANY_DOMAIN" },
          { type: "subdomain", index: 1, targetVariable: "APP_ENV", defaultValue: "prod" },
          { type: "subdomain", index: 2, targetVariable: "REGION" },
          { type: "subdomain", index: 4, targetVariable: "SHARD_ID", defaultValue: "shard-0" },
        ],
        actions: [
          {
            type: "banner",
            position: "top",
            text: "Env: {{$APP_ENV}} | TLD: {{$SITE_TLD}}",
            color: "#3b82f6",
          },
        ],
      });

      expect(config.extractions?.length).toBe(5);
    });
  });

  describe("Pipeline Integration & Variable Interpolation", () => {
    it("executes domain, subdomain, url, and query extractions directly with executeExtractions", () => {
      const ctx: PageEvaluationContext = {
        hostname: "app.internal.corp.example.com",
        pathname: "/settings",
        search: "?tenant=qa",
        href: "https://app.internal.corp.example.com/settings?tenant=qa",
      };
      const vars = executeExtractions(
        [
          { type: "domain", part: "domain", targetVariable: "DOMAIN_VAR" },
          { type: "subdomain", index: 1, targetVariable: "SUB1_VAR" },
          { type: "url", part: "pathname", targetVariable: "PATH_VAR" },
          { type: "query", key: "tenant", targetVariable: "TENANT_VAR" },
        ],
        ctx
      );
      expect(vars.DOMAIN_VAR).toBe("example");
      expect(vars.SUB1_VAR).toBe("corp");
      expect(vars.PATH_VAR).toBe("/settings");
      expect(vars.TENANT_VAR).toBe("qa");
    });

    it("executes domain & subdomain extractions and interpolates variables into banner action", () => {
      const config: Configuration = {
        id: "pipeline-test",
        name: "Test Pipeline",
        enabled: true,
        triggers: [{ type: "host", pattern: "co.uk", includeSubdomains: true }],
        extractions: [
          { type: "domain", part: "tld", targetVariable: "SITE_TLD" },
          { type: "domain", part: "domain", targetVariable: "ORG_NAME" },
          { type: "subdomain", index: 1, targetVariable: "ENV_NAME" },
          { type: "subdomain", index: 2, targetVariable: "REGION", defaultValue: "global" },
        ],
        transformations: [],
        actions: [
          {
            type: "banner",
            position: "top",
            text: "Org: {{$ORG_NAME}} ({{$ENV_NAME}}) - Region: {{$REGION}} [TLD: {{$SITE_TLD}}]",
          },
        ],
      };

      const ctx: PageEvaluationContext = {
        hostname: "qa.acme.co.uk",
        pathname: "/dashboard",
        search: "",
        href: "https://qa.acme.co.uk:8443/dashboard",
      };

      const banners = getActiveBanners([config], ctx);
      expect(banners.length).toBe(1);
      expect(banners[0].text).toBe("Org: acme (qa) - Region: global [TLD: co.uk]");
    });
  });
});

describe("Domain Extraction: IP addresses, localhost and ports", () => {
  const cases: Array<[string, string, string]> = [
    ["IPv4", "http://10.0.0.5/", "10.0.0.5"],
    ["IPv4 + port", "http://10.0.0.5:8080/admin", "10.0.0.5"],
    ["IPv6", "http://[2001:db8::1]/", "2001:db8::1"],
    ["bracketed IPv6 + port", "http://[::1]:8080/", "::1"],
    ["localhost", "http://localhost/", "localhost"],
    ["localhost:3000", "http://localhost:3000/app", "localhost"],
  ];

  for (const [label, url, host] of cases) {
    it(`${label}: hostname is '${host}', no fake TLD/DOMAIN/SUBDOMAIN parts`, () => {
      const parts = deconstructDomain(url);
      expect(parts.hostname).toBe(host);
      expect(parts.tld).toBeUndefined();
      expect(parts.domain).toBeUndefined();
      expect(parts.subdomains).toEqual([]);
      expect(extractDomainPart(url, { part: "tld" })).toBeUndefined();
      expect(extractDomainPart(url, { part: "domain" })).toBeUndefined();
      expect(extractSubdomain(url, { index: 1 })).toBeUndefined();
    });
  }

  it("extractHostname handles raw (protocol-less) IP hosts", () => {
    expect(extractHostname("10.0.0.5:8080")).toBe("10.0.0.5");
    expect(extractHostname("[::1]:8080")).toBe("::1");
    expect(extractHostname("[2001:db8::1]")).toBe("2001:db8::1");
    expect(extractHostname("::1")).toBe("::1");
    expect(extractHostname("2001:db8::1")).toBe("2001:db8::1");
  });

  it("executeExtractions applies defaults for an IP page context", () => {
    const ctx: PageEvaluationContext = {
      hostname: "10.0.0.5",
      pathname: "/",
      search: "",
      href: "http://10.0.0.5:8080/",
    };
    const vars = executeExtractions(
      [
        { type: "domain", part: "tld", targetVariable: "T", defaultValue: "none" },
        { type: "subdomain", index: 1, targetVariable: "ENV", defaultValue: "prod" },
      ],
      ctx
    );
    expect(vars).toEqual({ T: "none", ENV: "prod" });
  });
});

describe("Domain Extraction: Public Suffix List rules", () => {
  it("treats private-section suffixes as public suffixes (github.io, s3.amazonaws.com)", () => {
    expect(deconstructDomain("https://team.foo.github.io/x")).toEqual({
      hostname: "team.foo.github.io",
      tld: "github.io",
      domain: "foo",
      subdomains: ["team"],
    });
    expect(deconstructDomain("bucket.s3.amazonaws.com")).toMatchObject({ tld: "s3.amazonaws.com", domain: "bucket" });
  });

  it("applies wildcard and exception rules (*.ck and !www.ck)", () => {
    expect(deconstructDomain("shop.example.co.ck")).toMatchObject({ tld: "co.ck", domain: "example", subdomains: ["shop"] });
    expect(deconstructDomain("www.ck")).toMatchObject({ tld: "ck", domain: "www", subdomains: [] });
  });

  it("resolves internationalised names in Unicode and in punycode", () => {
    expect(deconstructDomain("shop.example.公司.cn")).toMatchObject({ tld: "公司.cn", domain: "example", subdomains: ["shop"] });
    expect(deconstructDomain("www.xn--bcher-kva.de")).toMatchObject({ tld: "de", domain: "xn--bcher-kva", subdomains: ["www"] });
  });

  it("keeps every subdomain label under an unlisted TLD", () => {
    expect(deconstructDomain("api.eu.corp.internal")).toEqual({
      hostname: "api.eu.corp.internal",
      tld: "internal",
      domain: "corp",
      subdomains: ["eu", "api"],
    });
  });

  it("uses the label split when the host is itself a public suffix", () => {
    expect(deconstructDomain("github.io")).toEqual({ hostname: "github.io", tld: "io", domain: "github", subdomains: [] });
  });

  it("keeps labels that are not valid in DNS names (underscore) in the split", () => {
    expect(deconstructDomain("under_score.example.com")).toMatchObject({ tld: "com", domain: "example", subdomains: ["under_score"] });
  });

  it("uses the label split when the list gives no registrable domain (foo.localhost)", () => {
    expect(deconstructDomain("foo.localhost")).toEqual({ hostname: "foo.localhost", tld: "localhost", domain: "foo", subdomains: [] });
  });

  it("returns every part of an internationalised name in punycode, as the browser gives the hostname", () => {
    expect(deconstructDomain("http://пример.рф/")).toEqual({
      hostname: "xn--e1afmkfd.xn--p1ai",
      tld: "xn--p1ai",
      domain: "xn--e1afmkfd",
      subdomains: [],
    });
    expect(deconstructDomain("a.xn--e1afmkfd.xn--p1ai")).toMatchObject({ tld: "xn--p1ai", subdomains: ["a"] });
  });

  it("reaches deep subdomains under an unlisted .internal host", () => {
    const url = "https://api.eu.corp.internal/health";
    expect(extractSubdomain(url, { index: 1 })).toBe("eu");
    expect(extractSubdomain(url, { index: 2 })).toBe("api");
    expect(extractSubdomain("a.b.c.corp.internal", { index: 3 })).toBe("a");
  });
});
