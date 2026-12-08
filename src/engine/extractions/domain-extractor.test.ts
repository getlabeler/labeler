import { describe, it, expect } from "bun:test";
import {
  deconstructDomain,
  extractHostname,
  extractDomainVariable,
  executeExtractions,
} from "./index";
import {
  domainExtractionSchema,
  configurationSchema,
  normaliseDomainSourceVariable,
  type Configuration,
  type DomainSourceVariable,
} from "../../schema/configuration";
import { getActiveBanners } from "../pipeline";
import type { PageEvaluationContext } from "../context/page-context";

describe("Domain Extraction Engine (Spec 02.1)", () => {
  describe("Host Deconstruction & PSL Awareness", () => {
    it("extracts TLD, DOMAIN, SUBDOMAIN_1, SUBDOMAIN_2 from standard hierarchy", () => {
      const url = "https://sub2.sub1.example.com/app";

      expect(extractDomainVariable(url, { targetVariable: "TOP_TLD", sourceVariable: "TLD" })).toBe("com");
      expect(extractDomainVariable(url, { targetVariable: "S_DOMAIN", sourceVariable: "DOMAIN" })).toBe("example");
      expect(extractDomainVariable(url, { targetVariable: "SUB_ONE", sourceVariable: "SUBDOMAIN_1" })).toBe("sub1");
      expect(extractDomainVariable(url, { targetVariable: "SUB_TWO", sourceVariable: "SUBDOMAIN_2" })).toBe("sub2");
    });

    it("extracts SUBDOMAIN_3 from three-tier subdomain hierarchy", () => {
      const url = "https://sub3.sub2.sub1.example.com/app";

      expect(extractDomainVariable(url, { targetVariable: "SUB_THREE", sourceVariable: "SUBDOMAIN_3" })).toBe("sub3");
    });

    it("accurately resolves multi-part public suffixes using Public Suffix List (co.uk)", () => {
      const url = "https://sub1.company.co.uk/portal";

      expect(extractDomainVariable(url, { targetVariable: "UK_TLD", sourceVariable: "TLD" })).toBe("co.uk");
      expect(extractDomainVariable(url, { targetVariable: "UK_DOMAIN", sourceVariable: "DOMAIN" })).toBe("company");
      expect(extractDomainVariable(url, { targetVariable: "UK_SUB1", sourceVariable: "SUBDOMAIN_1" })).toBe("sub1");
    });

    it("accurately resolves other multi-part public suffixes (com.au)", () => {
      const url = "https://service.tenant.app.com.au/login";

      expect(extractDomainVariable(url, { targetVariable: "TLD_AU", sourceVariable: "TLD" })).toBe("com.au");
      expect(extractDomainVariable(url, { targetVariable: "DOM_AU", sourceVariable: "DOMAIN" })).toBe("app");
      expect(extractDomainVariable(url, { targetVariable: "SUB1_AU", sourceVariable: "SUBDOMAIN_1" })).toBe("tenant");
      expect(extractDomainVariable(url, { targetVariable: "SUB2_AU", sourceVariable: "SUBDOMAIN_2" })).toBe("service");
    });
  });

  describe("Dynamic SUBDOMAIN_N Integer Indexing", () => {
    const url = "https://beta.eu-west.corp.internal.example.org:8443/home";

    it("indexes subdomains right-to-left relative to DOMAIN", () => {
      expect(
        extractDomainVariable(url, {
          targetVariable: "SUB_1",
          sourceVariable: "SUBDOMAIN_N",
          subdomainIndex: 1,
        })
      ).toBe("internal");

      expect(
        extractDomainVariable(url, {
          targetVariable: "SUB_2",
          sourceVariable: "SUBDOMAIN_N",
          subdomainIndex: 2,
        })
      ).toBe("corp");

      expect(
        extractDomainVariable(url, {
          targetVariable: "SUB_3",
          sourceVariable: "SUBDOMAIN_N",
          subdomainIndex: 3,
        })
      ).toBe("eu-west");

      expect(
        extractDomainVariable(url, {
          targetVariable: "SUB_4",
          sourceVariable: "SUBDOMAIN_N",
          subdomainIndex: 4,
        })
      ).toBe("beta");
    });
  });

  describe("Missing Subdomains & Default Values", () => {
    const url = "https://example.com/welcome";

    it("leaves variable undefined when requested subdomain does not exist and no defaultValue is provided", () => {
      const result = extractDomainVariable(url, {
        targetVariable: "ENV",
        sourceVariable: "SUBDOMAIN_1",
      });
      expect(result).toBeUndefined();
    });

    it("assigns defaultValue when requested subdomain does not exist and defaultValue is provided", () => {
      const result = extractDomainVariable(url, {
        targetVariable: "ENV",
        sourceVariable: "SUBDOMAIN_1",
        defaultValue: "production",
      });
      expect(result).toBe("production");
    });

    it("handles out-of-range SUBDOMAIN_N with defaultValue", () => {
      const result = extractDomainVariable("https://app.example.com", {
        targetVariable: "SHARD",
        sourceVariable: "SUBDOMAIN_N",
        subdomainIndex: 5,
        defaultValue: "shard-0",
      });
      expect(result).toBe("shard-0");
    });

    it("leaves out-of-range SUBDOMAIN_N undefined when no defaultValue is specified", () => {
      const result = extractDomainVariable("https://app.example.com", {
        targetVariable: "SHARD",
        sourceVariable: "SUBDOMAIN_N",
        subdomainIndex: 5,
      });
      expect(result).toBeUndefined();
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

      expect(extractDomainVariable(url, { targetVariable: "MY_DOMAIN", sourceVariable: "DOMAIN" })).toBe("acme");
      expect(extractDomainVariable(url, { targetVariable: "MY_SUB", sourceVariable: "SUBDOMAIN_1" })).toBe("staging");
    });

    it("normalizes mixed-case hostnames to lowercase", () => {
      const url = "HTTPS://Dev-App.EXAMPLE.CO.UK:8080/Path?Query=1";

      expect(extractDomainVariable(url, { targetVariable: "TLD", sourceVariable: "TLD" })).toBe("co.uk");
      expect(extractDomainVariable(url, { targetVariable: "DOM", sourceVariable: "DOMAIN" })).toBe("example");
      expect(extractDomainVariable(url, { targetVariable: "SUB", sourceVariable: "SUBDOMAIN_1" })).toBe("dev-app");
    });
  });

  describe("Schema Validation", () => {
    it("validates a compliant domain extraction schema", () => {
      const valid = domainExtractionSchema.parse({
        type: "domain",
        sourceVariable: "TLD",
        targetVariable: "SITE_TLD",
      });
      expect(valid.sourceVariable).toBe("TLD");
      expect(valid.targetVariable).toBe("SITE_TLD");
    });

    it("validates SUBDOMAIN_N with valid integer index", () => {
      const valid = domainExtractionSchema.parse({
        type: "domain",
        sourceVariable: "SUBDOMAIN_N",
        subdomainIndex: 4,
        targetVariable: "SHARD_ID",
        defaultValue: "shard-0",
      });
      expect(valid.subdomainIndex).toBe(4);
    });

    it("rejects targetVariable violating naming regex ^[a-zA-Z][a-zA-Z0-9_]*$", () => {
      expect(() => {
        domainExtractionSchema.parse({
          type: "domain",
          sourceVariable: "DOMAIN",
          targetVariable: "123_invalid",
        });
      }).toThrow();

      expect(() => {
        domainExtractionSchema.parse({
          type: "domain",
          sourceVariable: "DOMAIN",
          targetVariable: "$INVALID_WITH_PREFIX",
        });
      }).toThrow();
    });

    it("rejects SUBDOMAIN_N when subdomainIndex is omitted", () => {
      expect(() => {
        domainExtractionSchema.parse({
          type: "domain",
          sourceVariable: "SUBDOMAIN_N",
          targetVariable: "SUB_N",
        });
      }).toThrow();
    });

    it("rejects SUBDOMAIN_N when subdomainIndex is less than 1", () => {
      expect(() => {
        domainExtractionSchema.parse({
          type: "domain",
          sourceVariable: "SUBDOMAIN_N",
          subdomainIndex: 0,
          targetVariable: "SUB_N",
        });
      }).toThrow();
    });

    it("validates full configuration with multiple domain extractions", () => {
      const config: Configuration = configurationSchema.parse({
        id: "cfg-domain-test",
        name: "Multi-Tenant App",
        isActive: true,
        triggers: [
          {
            type: "domain",
            pattern: "example.co.uk",
            matchType: "subdomain",
          },
        ],
        extractions: [
          {
            type: "domain",
            sourceVariable: "TLD",
            targetVariable: "SITE_TLD",
          },
          {
            type: "domain",
            sourceVariable: "DOMAIN",
            targetVariable: "COMPANY_DOMAIN",
          },
          {
            type: "domain",
            sourceVariable: "SUBDOMAIN_1",
            targetVariable: "APP_ENV",
            defaultValue: "prod",
          },
          {
            type: "domain",
            sourceVariable: "SUBDOMAIN_2",
            targetVariable: "REGION",
          },
          {
            type: "domain",
            sourceVariable: "SUBDOMAIN_N",
            subdomainIndex: 4,
            targetVariable: "SHARD_ID",
            defaultValue: "shard-0",
          },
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
    it("executes domain extractions directly with executeExtractions", () => {
      const ctx: PageEvaluationContext = {
        hostname: "app.internal.corp.example.com",
        pathname: "/settings",
        search: "?tenant=qa",
        href: "https://app.internal.corp.example.com/settings?tenant=qa",
      };
      const vars = executeExtractions(
        [
          { type: "domain", sourceVariable: "DOMAIN", targetVariable: "DOMAIN_VAR" },
          { type: "domain", sourceVariable: "SUBDOMAIN_1", targetVariable: "SUB1_VAR" },
          { type: "path", targetVariable: "PATH_VAR" },
          { type: "query", paramKey: "tenant", targetVariable: "TENANT_VAR" },
        ],
        ctx
      );
      expect(vars.DOMAIN_VAR).toBe("example");
      expect(vars.SUB1_VAR).toBe("corp");
      expect(vars.PATH_VAR).toBe("/settings");
      expect(vars.TENANT_VAR).toBe("qa");
    });

    it("executes domain extractions and interpolates variables into banner action", () => {
      const config: Configuration = {
        id: "pipeline-test",
        name: "Test Pipeline",
        isActive: true,
        triggers: [
          {
            type: "domain",
            pattern: "co.uk",
            matchType: "subdomain",
          },
        ],
        extractions: [
          {
            type: "domain",
            sourceVariable: "TLD",
            targetVariable: "SITE_TLD",
          },
          {
            type: "domain",
            sourceVariable: "DOMAIN",
            targetVariable: "ORG_NAME",
          },
          {
            type: "domain",
            sourceVariable: "SUBDOMAIN_1",
            targetVariable: "ENV_NAME",
          },
          {
            type: "domain",
            sourceVariable: "SUBDOMAIN_2",
            targetVariable: "REGION",
            defaultValue: "global",
          },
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

describe("Domain Extraction: legacy UI source values (finding 1)", () => {
  it("normalises legacy UI sourceVariable 'subdomain1' to SUBDOMAIN_1", () => {
    expect(
      extractDomainVariable("https://dev.example.com", { type: "domain", sourceVariable: "subdomain1", targetVariable: "ENV" })
    ).toBe("dev");
  });

  it("normalises legacy UI sourceVariable 'subdomain2' and 'subdomain_n' (with index)", () => {
    const url = "https://a.b.example.com";
    expect(extractDomainVariable(url, { sourceVariable: "subdomain2", targetVariable: "X" })).toBe("a");
    expect(extractDomainVariable(url, { sourceVariable: "subdomain_n", subdomainIndex: 2, targetVariable: "X" })).toBe("a");
  });

  it("accepts spec-style 'SUBDOMAIN_1' stored in legacy subdomainLevel", () => {
    expect(
      extractDomainVariable("https://dev.example.com", { subdomainLevel: "SUBDOMAIN_1", targetVariable: "ENV" })
    ).toBe("dev");
  });
});

describe("Domain Extraction: 'Full Domain' UI option (finding 2)", () => {
  const url = "https://app.staging.example.com:8443/x";

  it("maps legacy 'domain' (UI label 'Full Domain') to the full hostname", () => {
    expect(extractDomainVariable(url, { sourceVariable: "domain", targetVariable: "HOST" })).toBe("app.staging.example.com");
    expect(extractDomainVariable(url, { subdomainLevel: "domain", targetVariable: "HOST" })).toBe("app.staging.example.com");
  });

  it("keeps spec 'DOMAIN' as the registrable name", () => {
    expect(extractDomainVariable(url, { sourceVariable: "DOMAIN", targetVariable: "D" })).toBe("example");
  });
});

describe("Domain Extraction: HOSTNAME source variable", () => {
  it("HOSTNAME is the full hostname without the port", () => {
    expect(
      extractDomainVariable("https://app.staging.example.com:8443/x", { sourceVariable: "HOSTNAME", targetVariable: "H" })
    ).toBe("app.staging.example.com");
  });

  it("HOSTNAME on an IP host is the IP address", () => {
    expect(extractDomainVariable("http://10.0.0.5:8080/", { sourceVariable: "HOSTNAME", targetVariable: "H" })).toBe("10.0.0.5");
    expect(extractDomainVariable("http://[::1]:3000/", { sourceVariable: "HOSTNAME", targetVariable: "H" })).toBe("::1");
  });

  it("the schema accepts HOSTNAME", () => {
    const parsed = domainExtractionSchema.parse({ type: "domain", sourceVariable: "HOSTNAME", targetVariable: "HOST" });
    expect(parsed.sourceVariable).toBe("HOSTNAME");
  });
});

describe("normaliseDomainSourceVariable", () => {
  it.each([
    ["domain", "HOSTNAME"],
    ["hostname", "HOSTNAME"],
    ["HOSTNAME", "HOSTNAME"],
    ["DOMAIN", "DOMAIN"],
    ["tld", "TLD"],
    ["subdomain1", "SUBDOMAIN_1"],
    ["subdomain2", "SUBDOMAIN_2"],
    ["subdomain_n", "SUBDOMAIN_N"],
    ["SUBDOMAIN_3", "SUBDOMAIN_3"],
    [" subdomain1 ", "SUBDOMAIN_1"],
  ])("maps %s to %s", (raw, expected) => {
    expect(normaliseDomainSourceVariable(raw)).toBe(expected as DomainSourceVariable);
  });

  it.each([[undefined], [""], ["   "], ["subdomain9"], ["nonsense"]])("returns undefined for %p", (raw) => {
    expect(normaliseDomainSourceVariable(raw)).toBeUndefined();
  });
});

describe("Domain Extraction: IP addresses, localhost and ports (finding 3)", () => {
  const hierarchyVars = ["TLD", "DOMAIN", "SUBDOMAIN_1", "SUBDOMAIN_2", "SUBDOMAIN_3"] as const;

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
    });

    it(`${label}: hierarchy variables fall back to defaultValue, 'Full Domain' yields host`, () => {
      for (const v of hierarchyVars) {
        expect(extractDomainVariable(url, { sourceVariable: v, targetVariable: "V", defaultValue: "dflt" })).toBe("dflt");
        expect(extractDomainVariable(url, { sourceVariable: v, targetVariable: "V" })).toBeUndefined();
      }
      expect(
        extractDomainVariable(url, { sourceVariable: "SUBDOMAIN_N", subdomainIndex: 1, targetVariable: "V", defaultValue: "dflt" })
      ).toBe("dflt");
      expect(extractDomainVariable(url, { sourceVariable: "domain", targetVariable: "HOST" })).toBe(host);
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
        { type: "domain", sourceVariable: "TLD", targetVariable: "T", defaultValue: "none" },
        { type: "domain", sourceVariable: "SUBDOMAIN_1", targetVariable: "ENV", defaultValue: "prod" },
      ],
      ctx
    );
    expect(vars).toEqual({ T: "none", ENV: "prod" });
  });
});

// The Public Suffix List comes from `tldts` (it replaced `psl`, content-script/task-02).
// These cases pin the PSL behaviour. The old package's results are kept, except two documented
// changes (specs/02-extract/domain/spec.md rule 2): deep labels under an unlisted TLD, and IDN TLDs.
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

  it("keeps every subdomain label under an unlisted TLD (psl dropped all but one)", () => {
    // psl 1.15 returned subdomain "eu" for api.eu.corp.internal, so SUBDOMAIN_2 was undefined.
    expect(deconstructDomain("api.eu.corp.internal")).toEqual({
      hostname: "api.eu.corp.internal",
      tld: "internal",
      domain: "corp",
      subdomains: ["eu", "api"],
    });
  });

  it("uses the label split when the host is itself a public suffix", () => {
    // github.io is a listed suffix with no registrable label in front of it.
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
});

describe("Domain Extraction: deep subdomains under an unlisted TLD (psl bug, fixed by tldts)", () => {
  it("SUBDOMAIN_2 and SUBDOMAIN_N reach every label of a .internal host", () => {
    const url = "https://api.eu.corp.internal/health";
    expect(extractDomainVariable(url, { sourceVariable: "SUBDOMAIN_1", targetVariable: "S1" })).toBe("eu");
    expect(extractDomainVariable(url, { sourceVariable: "SUBDOMAIN_2", targetVariable: "S2" })).toBe("api");
    expect(
      extractDomainVariable("a.b.c.corp.internal", { sourceVariable: "SUBDOMAIN_N", subdomainIndex: 3, targetVariable: "S3" })
    ).toBe("a");
  });
});
