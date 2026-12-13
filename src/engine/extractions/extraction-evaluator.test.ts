import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import type { Extraction } from "../../schema/configuration";
import { recordPageData, type PageDataRecords, type PageEvaluationContext } from "../context/page-context";
import { executeExtractions } from "./extraction-evaluator";

function ctxFromUrl(
  url: string,
  records: PageDataRecords = {}
): PageEvaluationContext {
  const u = new URL(url);
  return {
    hostname: u.hostname,
    port: u.port,
    pathname: u.pathname,
    search: u.search,
    href: u.href,
    data: recordPageData(records),
  };
}

function run(ext: Extraction, ctx: PageEvaluationContext) {
  return executeExtractions([ext], ctx);
}

let warnSpy: ReturnType<typeof spyOn>;
beforeEach(() => {
  warnSpy = spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  warnSpy.mockRestore();
});

// --- Path extraction via { type: "url", part: "pathname" } ---
describe("url pathname extraction", () => {
  test("decodes percent-encoded spaces in the path", () => {
    const vars = run(
      { type: "url", part: "pathname", targetVariable: "TEAM_PATH" },
      ctxFromUrl("https://x.io/teams/Acme%20Corp")
    );
    expect(vars.TEAM_PATH).toBe("/teams/Acme Corp");
  });

  test("decodes the spec example /projects/Alpha%20Project/overview", () => {
    const vars = run(
      { type: "url", part: "pathname", targetVariable: "DECODED_PATH" },
      ctxFromUrl("https://app.example.com/projects/Alpha%20Project/overview")
    );
    expect(vars.DECODED_PATH).toBe("/projects/Alpha Project/overview");
  });

  test("decodes %2F and Unicode percent-encoding", () => {
    const vars = run(
      { type: "url", part: "pathname", targetVariable: "P" },
      ctxFromUrl("https://x.io/a%2Fb/caf%C3%A9")
    );
    expect(vars.P).toBe("/a/b/café");
  });

  test("falls back to the raw path when percent-encoding is malformed", () => {
    const vars = run(
      { type: "url", part: "pathname", targetVariable: "P" },
      { ...ctxFromUrl("https://x.io/"), href: "", pathname: "/bad%E0%A4%A" }
    );
    expect(vars.P).toBe("/bad%E0%A4%A");
  });

  test("keeps root path and excludes query and hash", () => {
    expect(run({ type: "url", part: "pathname", targetVariable: "P" }, ctxFromUrl("https://x.io/")).P).toBe("/");
    expect(
      run(
        { type: "url", part: "pathname", targetVariable: "P" },
        ctxFromUrl("https://platform.io/clusters/prod-east/nodes?status=active#metrics")
      ).P
    ).toBe("/clusters/prod-east/nodes");
  });

  test("empty-string defaultValue is preserved when pathname is unavailable", () => {
    const vars = run(
      { type: "url", part: "pathname", targetVariable: "P", defaultValue: "" },
      { hostname: "x.io", pathname: "", search: "", href: "" }
    );
    expect("P" in vars).toBe(true);
    expect(vars.P).toBe("");
  });

  test("undefined when pathname unavailable and no defaultValue", () => {
    const vars = run(
      { type: "url", part: "pathname", targetVariable: "P" },
      { hostname: "x.io", pathname: "", search: "", href: "" }
    );
    expect(vars.P).toBeUndefined();
  });
});

// --- Cookie extraction (specs/02-extract/cookies/spec.md) ---
describe("cookie extraction", () => {
  test("reads a named cookie", () => {
    const vars = run(
      { type: "cookie", key: "tenant", targetVariable: "TENANT" },
      ctxFromUrl("https://app.io/", { cookies: { tenant: "acme" } })
    );
    expect(vars.TENANT).toBe("acme");
  });

  test("URI-decodes cookie values", () => {
    const vars = run(
      { type: "cookie", key: "org", targetVariable: "ORG" },
      ctxFromUrl("https://app.io/", { cookies: { org: "Acme%20Corp" } })
    );
    expect(vars.ORG).toBe("Acme Corp");
  });

  test("missing cookie applies defaultValue (including empty string)", () => {
    const ctx = ctxFromUrl("https://app.io/");
    expect(run({ type: "cookie", key: "tenant_id", targetVariable: "T", defaultValue: "default-tenant" }, ctx).T).toBe(
      "default-tenant"
    );
    const vars = run({ type: "cookie", key: "tenant_id", targetVariable: "T", defaultValue: "" }, ctx);
    expect(vars.T).toBe("");
    expect(run({ type: "cookie", key: "tenant_id", targetVariable: "T" }, ctx).T).toBeUndefined();
  });

  test("capture extracts group 1 from the cookie value", () => {
    const vars = run(
      { type: "cookie", key: "session", capture: { pattern: "^env-(\\w+)$" }, targetVariable: "ENV" },
      ctxFromUrl("https://app.io/", { cookies: { session: "env-staging" } })
    );
    expect(vars.ENV).toBe("staging");
  });

  test("invalid regex is logged, does not throw, and applies defaultValue", () => {
    let vars: Record<string, string | undefined> = {};
    expect(() => {
      vars = run(
        { type: "cookie", key: "tenant", capture: { pattern: "([" }, targetVariable: "T", defaultValue: "fb" },
        ctxFromUrl("https://app.io/", { cookies: { tenant: "acme" } })
      );
    }).not.toThrow();
    expect(vars.T).toBe("fb");
    expect(warnSpy).toHaveBeenCalled();
  });
});

// --- Cookie JSON Path + Capture ---
describe("cookie extraction with jsonPath and capture (cloud console identity cookie)", () => {
  const ACCOUNT_PATTERN = "^arn:aws[\\w-]*:[^:]*::(\\d{12}):";
  const identityCookie = (identity: Record<string, string>) =>
    ctxFromUrl("https://console.example.test/", {
      cookies: { "console-userInfo": encodeURIComponent(JSON.stringify(identity)) },
    });
  const accountExtraction = (extra: Partial<Extract<Extraction, { type: "cookie" }>> = {}): Extraction => ({
    type: "cookie",
    key: "console-userInfo",
    jsonPath: "arn",
    capture: { pattern: ACCOUNT_PATTERN },
    targetVariable: "ACCOUNT_ID",
    ...extra,
  });

  test("decodes, reads the JSON path, then captures the account ID", () => {
    const vars = run(
      accountExtraction(),
      identityCookie({ arn: "arn:aws:iam::123456789012:user/dev-admin", alias: "acme-dev" })
    );
    expect(vars.ACCOUNT_ID).toBe("123456789012");
  });

  test("an assumed-role STS ARN gives the same kind of account ID", () => {
    const vars = run(
      accountExtraction(),
      identityCookie({ arn: "arn:aws:sts::210987654321:assumed-role/Admin/session" })
    );
    expect(vars.ACCOUNT_ID).toBe("210987654321");
  });

  test("a pattern without groups gives the whole match", () => {
    const vars = run(
      accountExtraction({ capture: { pattern: "\\d{12}" } }),
      identityCookie({ arn: "arn:aws:iam::123456789012:user/dev-admin" })
    );
    expect(vars.ACCOUNT_ID).toBe("123456789012");
  });

  test("a pattern that does not match applies the defaultValue", () => {
    const vars = run(accountExtraction({ defaultValue: "unknown" }), identityCookie({ arn: "not-an-arn" }));
    expect(vars.ACCOUNT_ID).toBe("unknown");
  });

  test("an invalid pattern applies the defaultValue and does not throw", () => {
    let vars: Record<string, string | undefined> = {};
    expect(() => {
      vars = run(
        accountExtraction({ capture: { pattern: "(?=arn)(\\d+" }, defaultValue: "unknown" }),
        identityCookie({ arn: "arn:aws:iam::123456789012:user/dev-admin" })
      );
    }).not.toThrow();
    expect(vars.ACCOUNT_ID).toBe("unknown");
    expect(warnSpy).toHaveBeenCalled();
  });
});

// --- Web storage extraction (kebab-case local-storage / session-storage) ---
describe("storage extraction", () => {
  test("reads a flat key from local-storage", () => {
    const vars = run(
      { type: "local-storage", key: "current_environment", targetVariable: "ENV" },
      ctxFromUrl("https://app.io/", { localStorage: { current_environment: "staging-west" } })
    );
    expect(vars.ENV).toBe("staging-west");
  });

  test("reads a key from session-storage", () => {
    const vars = run(
      { type: "session-storage", key: "active_role", targetVariable: "ROLE" },
      ctxFromUrl("https://app.io/", { sessionStorage: { active_role: "super-admin" } })
    );
    expect(vars.ROLE).toBe("super-admin");
  });

  test("traverses a jsonPath with dot notation and array indices", () => {
    const session = JSON.stringify({
      user: { organization: { name: "Acme Widgets", tier: "enterprise-sandbox" }, roles: ["owner", "dev"] },
    });
    const ctx = ctxFromUrl("https://app.io/", { localStorage: { user_session: session } });
    expect(
      run({ type: "local-storage", key: "user_session", jsonPath: "user.organization.tier", targetVariable: "TIER" }, ctx)
        .TIER
    ).toBe("enterprise-sandbox");
    expect(
      run({ type: "local-storage", key: "user_session", jsonPath: "user.roles[1]", targetVariable: "R" }, ctx).R
    ).toBe("dev");
  });

  test("malformed JSON is logged and applies defaultValue", () => {
    const vars = run(
      { type: "local-storage", key: "corrupted_key", jsonPath: "data.id", targetVariable: "ID", defaultValue: "unknown" },
      ctxFromUrl("https://app.io/", { localStorage: { corrupted_key: "not-json-{" } })
    );
    expect(vars.ID).toBe("unknown");
    expect(warnSpy).toHaveBeenCalled();
  });

  test("jsonPath resolving to a non-primitive applies defaultValue", () => {
    const vars = run(
      { type: "local-storage", key: "s", jsonPath: "user", targetVariable: "U", defaultValue: "none" },
      ctxFromUrl("https://app.io/", { localStorage: { s: '{"user":{"a":1}}' } })
    );
    expect(vars.U).toBe("none");
  });

  test("missing storage key applies defaultValue", () => {
    const vars = run(
      { type: "session-storage", key: "env", targetVariable: "E", defaultValue: "fallback-env" },
      ctxFromUrl("https://app.io/")
    );
    expect(vars.E).toBe("fallback-env");
  });
});

// --- URL extraction (specs/02-extract/url/**) ---
describe("url extraction", () => {
  const url = "https://alpha.internal.net:3000/orgs/engineering/settings#security";

  test.each([
    ["href", url],
    ["hostname", "alpha.internal.net"],
    ["port", "3000"],
    ["pathname", "/orgs/engineering/settings"],
    ["hash", "#security"],
  ] as const)("extracts part=%s", (part, expected) => {
    const vars = run({ type: "url", part, targetVariable: "V" }, ctxFromUrl(url));
    expect(vars.V).toBe(expected);
  });

  test("works with an IP address host and port", () => {
    const ctx = ctxFromUrl("http://10.0.0.5:8080/admin/My%20Page#top%20section");
    expect(run({ type: "url", part: "hostname", targetVariable: "H" }, ctx).H).toBe("10.0.0.5");
    expect(run({ type: "url", part: "port", targetVariable: "P" }, ctx).P).toBe("8080");
    expect(run({ type: "url", part: "pathname", targetVariable: "PATH" }, ctx).PATH).toBe("/admin/My Page");
    expect(run({ type: "url", part: "hash", targetVariable: "HASH" }, ctx).HASH).toBe("#top section");
    expect(
      run({ type: "url", part: "hostname", capture: { pattern: "^10\\.0\\.0\\.(\\d+)$" }, targetVariable: "NODE" }, ctx).NODE
    ).toBe("5");
  });

  test("decodes path and hash", () => {
    const ctx = ctxFromUrl("https://x.io/a%20b#c%20d");
    expect(run({ type: "url", part: "pathname", targetVariable: "P" }, ctx).P).toBe("/a b");
    expect(run({ type: "url", part: "hash", targetVariable: "H" }, ctx).H).toBe("#c d");
  });

  test("a URL without a fragment (or with an empty one) gives undefined for hash, never an empty string", () => {
    for (const u of ["https://x.io/", "https://x.io/#", "http://127.0.0.1:4100/p?q=1"]) {
      const vars = run({ type: "url", part: "hash", targetVariable: "H" }, ctxFromUrl(u));
      expect("H" in vars).toBe(true);
      expect(vars.H).toBeUndefined();
    }
  });

  test("an empty or missing fragment applies the hash defaultValue", () => {
    for (const u of ["https://x.io/#", "http://127.0.0.1:4100/"]) {
      const vars = run({ type: "url", part: "hash", targetVariable: "H", defaultValue: "fallback" }, ctxFromUrl(u));
      expect(vars.H).toBe("fallback");
    }
  });

  test("missing port applies defaultValue", () => {
    const vars = run({ type: "url", part: "port", targetVariable: "P", defaultValue: "443" }, ctxFromUrl("https://x.io/"));
    expect(vars.P).toBe("443");
  });

  test("regex capture on hostname and href", () => {
    const vars = run(
      { type: "url", part: "hostname", capture: { pattern: "^([a-z0-9-]+)\\.service\\.com$" }, targetVariable: "SUB" },
      ctxFromUrl("https://billing-uat.service.com/dashboard")
    );
    expect(vars.SUB).toBe("billing-uat");

    const hrefVars = run(
      { type: "url", part: "href", capture: { pattern: "^https:\\/\\/cloud\\.io\\/tenants\\/([^\\/]+)" }, targetVariable: "TENANT" },
      ctxFromUrl("https://cloud.io/tenants/acme-corp/deployments/dep-9821")
    );
    expect(hrefVars.TENANT).toBe("acme-corp");
  });

  test("non-matching regex applies defaultValue", () => {
    const vars = run(
      { type: "url", part: "hostname", capture: { pattern: "^nope-(\\w+)$" }, targetVariable: "X", defaultValue: "dflt" },
      ctxFromUrl("https://x.io/")
    );
    expect(vars.X).toBe("dflt");
  });

  test("Bug 8: url hostname extraction strips IPv6 brackets", () => {
    const vars = executeExtractions(
      [{ type: "url", part: "hostname", targetVariable: "HOST" }],
      ctxFromUrl("http://[::1]:8080/")
    );
    expect(vars.HOST).toBe("::1");
  });
});

// --- Universal pattern capture across ALL 8 extraction types ---
describe("universal capture: { pattern, group } across all 8 extraction types", () => {
  const tenantUrl = "https://cloud.io/tenants/acme-corp/deployments/dep-9821";
  const tenantPattern = "^https:\\/\\/cloud\\.io\\/tenants\\/([^\\/]+)\\/deployments\\/([^\\/]+)";

  test("URL regex capture: extracts group 1, group 2, and group 0", () => {
    const vars = executeExtractions(
      [
        { type: "url", part: "href", capture: { pattern: tenantPattern, group: 1 }, targetVariable: "TENANT" },
        { type: "url", part: "href", capture: { pattern: tenantPattern, group: 2 }, defaultValue: "none", targetVariable: "DEP_ID" },
        {
          type: "url",
          part: "href",
          capture: { pattern: "/tenants/([^/]+)/deployments/([^/?#]+)", group: 0 },
          targetVariable: "SEGMENT",
        },
      ],
      ctxFromUrl(tenantUrl)
    );
    expect(vars.TENANT).toBe("acme-corp");
    expect(vars.DEP_ID).toBe("dep-9821");
    expect(vars.SEGMENT).toBe("/tenants/acme-corp/deployments/dep-9821");
  });

  test("URL regex capture: out-of-range and non-participating groups apply defaultValue", () => {
    const vars = executeExtractions(
      [
        {
          type: "url",
          part: "href",
          capture: { pattern: "/tenants/([^/]+)/deployments/([^/?#]+)", group: 5 },
          defaultValue: "oob-fallback",
          targetVariable: "OOB",
        },
        {
          type: "url",
          part: "href",
          capture: { pattern: "/tenants/([^/]+)(?:/deployments/([^/?#]+))?", group: 2 },
          defaultValue: "no-dep",
          targetVariable: "OPTIONAL_DEP",
        },
      ],
      ctxFromUrl("https://cloud.io/tenants/acme-corp")
    );
    expect(vars.OOB).toBe("oob-fallback");
    expect(vars.OPTIONAL_DEP).toBe("no-dep");
  });

  test("URL regex capture: named groups", () => {
    const vars = executeExtractions(
      [
        {
          type: "url",
          part: "href",
          capture: { pattern: "/tenants/(?<tenant>[^/]+)/deployments/(?<dep>[^/?#]+)", group: "dep" },
          targetVariable: "DEP_ID",
        },
        {
          type: "url",
          part: "href",
          capture: { pattern: "/tenants/(?<tenant>[^/]+)/deployments/(?<dep>[^/?#]+)", group: "nonexistent" },
          defaultValue: "missing",
          targetVariable: "UNKNOWN",
        },
      ],
      ctxFromUrl(tenantUrl)
    );
    expect(vars.DEP_ID).toBe("dep-9821");
    expect(vars.UNKNOWN).toBe("missing");
  });

  test("domain, subdomain, and query extractions all support capture", () => {
    const ctx = ctxFromUrl("https://pr-404.acme-prod.example.com/app?cluster=eu-west-2");
    const vars = executeExtractions(
      [
        {
          type: "domain",
          part: "domain",
          capture: { pattern: "^([a-z]+)$", group: 1 },
          targetVariable: "DOM",
        },
        {
          type: "subdomain",
          index: 2,
          capture: { pattern: "^pr-(?<num>\\d+)$", group: "num" },
          targetVariable: "PR_NUM",
        },
        {
          type: "subdomain",
          index: 1,
          capture: { pattern: "^[^-]+-(.+)$" },
          targetVariable: "SUB_ENV",
        },
        {
          type: "query",
          key: "cluster",
          capture: { pattern: "^([a-z]+-[a-z]+)-(\\d+)$", group: 1 },
          targetVariable: "REGION",
        },
      ],
      ctx
    );
    expect(vars.DOM).toBe("example");
    expect(vars.PR_NUM).toBe("404");
    expect(vars.SUB_ENV).toBe("prod");
    expect(vars.REGION).toBe("eu-west");
  });

  test("URL component extractions (pathname, hostname, hash) support capture", () => {
    const ctx = ctxFromUrl("https://billing-uat.service.com/orgs/eng/teams/core#tab=alerts/high");
    const vars = executeExtractions(
      [
        {
          type: "url",
          part: "hostname",
          capture: { pattern: "^([a-z]+)-([a-z]+)\\.", group: 2 },
          targetVariable: "ENV",
        },
        {
          type: "url",
          part: "pathname",
          capture: { pattern: "/orgs/(?<org>[^/]+)/teams/(?<team>[^/]+)", group: "team" },
          targetVariable: "TEAM",
        },
        {
          type: "url",
          part: "hash",
          capture: { pattern: "#tab=([^/]+)/([^/]+)", group: 2 },
          targetVariable: "SEVERITY",
        },
      ],
      ctx
    );
    expect(vars.ENV).toBe("uat");
    expect(vars.TEAM).toBe("core");
    expect(vars.SEVERITY).toBe("high");
  });

  test("cookie extraction supports capture (with and without jsonPath)", () => {
    const ctx = ctxFromUrl("https://console.example.test/", {
      cookies: {
        ctx: "prod:us-east-1",
        "console-userInfo": encodeURIComponent(
          JSON.stringify({ arn: "arn:aws:iam::123456789012:user/dev-admin" })
        ),
      },
    });
    const vars = executeExtractions(
      [
        {
          type: "cookie",
          key: "ctx",
          capture: { pattern: "^([^:]+):([^:]+)$", group: 2 },
          targetVariable: "REGION",
        },
        {
          type: "cookie",
          key: "console-userInfo",
          jsonPath: "arn",
          capture: { pattern: "^arn:aws:[^:]*::(?<account>\\d{12}):(?<principal>.+)$", group: "principal" },
          targetVariable: "PRINCIPAL",
        },
      ],
      ctx
    );
    expect(vars.REGION).toBe("us-east-1");
    expect(vars.PRINCIPAL).toBe("user/dev-admin");
  });

  test("local-storage and session-storage extractions support capture", () => {
    const ctx = ctxFromUrl("https://app.io/", {
      localStorage: {
        workspace: JSON.stringify({ slug: "acme/eu-west/prod" }),
      },
      sessionStorage: {
        role_tag: "tier:enterprise:admin",
      },
    });
    const vars = executeExtractions(
      [
        {
          type: "local-storage",
          key: "workspace",
          jsonPath: "slug",
          capture: { pattern: "^([^/]+)/([^/]+)/([^/]+)$", group: 3 },
          targetVariable: "LS_ENV",
        },
        {
          type: "local-storage",
          key: "workspace",
          jsonPath: "slug",
          capture: { pattern: "^(?<org>[^/]+)/(?<region>[^/]+)/(?<env>[^/]+)$", group: "region" },
          targetVariable: "LS_REGION",
        },
        {
          type: "session-storage",
          key: "role_tag",
          capture: { pattern: "^tier:([^:]+):([^:]+)$", group: 2 },
          targetVariable: "SS_ROLE",
        },
        {
          type: "session-storage",
          key: "role_tag",
          capture: { pattern: "^tier:(?<plan>[^:]+):(?<role>[^:]+)$", group: "plan" },
          targetVariable: "SS_PLAN",
        },
      ],
      ctx
    );
    expect(vars.LS_ENV).toBe("prod");
    expect(vars.LS_REGION).toBe("eu-west");
    expect(vars.SS_ROLE).toBe("admin");
    expect(vars.SS_PLAN).toBe("enterprise");
  });

  test("meta extraction supports capture", () => {
    const ctx = ctxFromUrl("https://app.io/", {
      metaName: { workspace: "acme/prod-eu/v2" },
    });
    const vars = executeExtractions(
      [
        {
          type: "meta",
          key: "workspace",
          capture: { pattern: "^([^/]+)/([^/]+)/([^/]+)$", group: 2 },
          targetVariable: "META_ENV",
        },
        {
          type: "meta",
          key: "workspace",
          capture: { pattern: "^(?<org>[^/]+)/(?<env>[^/]+)/(?<ver>[^/]+)$", group: "ver" },
          targetVariable: "META_VER",
        },
      ],
      ctx
    );
    expect(vars.META_ENV).toBe("prod-eu");
    expect(vars.META_VER).toBe("v2");
  });
});

describe("unknown extraction types", () => {
  test("log a warning and apply defaultValue", () => {
    const vars = run(
      { type: "bogus", targetVariable: "X", defaultValue: "d" } as unknown as Extraction,
      ctxFromUrl("https://x.io/")
    );
    expect(vars.X).toBe("d");
    expect(warnSpy).toHaveBeenCalled();
  });
});
