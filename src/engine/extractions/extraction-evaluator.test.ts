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

// --- Finding 1: path extraction (specs/02-extract/path/spec.md) ---
describe("path extraction", () => {
  test("decodes percent-encoded spaces in the path", () => {
    const vars = run(
      { type: "path", targetVariable: "TEAM_PATH" },
      ctxFromUrl("https://x.io/teams/Acme%20Corp")
    );
    expect(vars.TEAM_PATH).toBe("/teams/Acme Corp");
  });

  test("decodes the spec example /projects/Alpha%20Project/overview", () => {
    const vars = run(
      { type: "path", targetVariable: "DECODED_PATH" },
      ctxFromUrl("https://app.example.com/projects/Alpha%20Project/overview")
    );
    expect(vars.DECODED_PATH).toBe("/projects/Alpha Project/overview");
  });

  test("decodes %2F and Unicode percent-encoding", () => {
    const vars = run(
      { type: "path", targetVariable: "P" },
      ctxFromUrl("https://x.io/a%2Fb/caf%C3%A9")
    );
    expect(vars.P).toBe("/a/b/café");
  });

  test("falls back to the raw path when percent-encoding is malformed", () => {
    const vars = run(
      { type: "path", targetVariable: "P" },
      { ...ctxFromUrl("https://x.io/"), pathname: "/bad%E0%A4%A" }
    );
    expect(vars.P).toBe("/bad%E0%A4%A");
  });

  test("keeps root path and excludes query and hash", () => {
    expect(run({ type: "path", targetVariable: "P" }, ctxFromUrl("https://x.io/")).P).toBe("/");
    expect(
      run(
        { type: "path", targetVariable: "P" },
        ctxFromUrl("https://platform.io/clusters/prod-east/nodes?status=active#metrics")
      ).P
    ).toBe("/clusters/prod-east/nodes");
  });

  test("empty-string defaultValue is preserved when pathname is unavailable", () => {
    const vars = run(
      { type: "path", targetVariable: "P", defaultValue: "" },
      { ...ctxFromUrl("https://x.io/"), pathname: "" }
    );
    expect("P" in vars).toBe(true);
    expect(vars.P).toBe("");
  });

  test("undefined when pathname unavailable and no defaultValue", () => {
    const vars = run({ type: "path", targetVariable: "P" }, { ...ctxFromUrl("https://x.io/"), pathname: "" });
    expect(vars.P).toBeUndefined();
  });
});

// --- Finding 2: cookie extraction (specs/02-extract/cookies/spec.md) ---
describe("cookie extraction", () => {
  test("reads a named cookie", () => {
    const vars = run(
      { type: "cookie", key: "tenant", targetVariable: "TENANT" },
      ctxFromUrl("https://app.io/", { cookies: { tenant: "acme" } })
    );
    expect(vars.TENANT).toBe("acme");
  });

  test("accepts legacy `source: cookie`", () => {
    const vars = run(
      { source: "cookie", key: "account_mode", targetVariable: "MODE" },
      ctxFromUrl("https://app.io/", { cookies: { account_mode: "impersonation" } })
    );
    expect(vars.MODE).toBe("impersonation");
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

  test("pattern captures group 1 from the cookie value", () => {
    const vars = run(
      { type: "cookie", key: "session", pattern: "^env-(\\w+)$", targetVariable: "ENV" },
      ctxFromUrl("https://app.io/", { cookies: { session: "env-staging" } })
    );
    expect(vars.ENV).toBe("staging");
  });

  test("invalid regex is logged, does not throw, and applies defaultValue", () => {
    let vars: Record<string, string | undefined> = {};
    expect(() => {
      vars = run(
        { type: "cookie", key: "tenant", pattern: "([", targetVariable: "T", defaultValue: "fb" },
        ctxFromUrl("https://app.io/", { cookies: { tenant: "acme" } })
      );
    }).not.toThrow();
    expect(vars.T).toBe("fb");
    expect(warnSpy).toHaveBeenCalled();
  });
});

// --- Cookie JSON Path + Pattern (specs/02-extract/cookies/spec.md §1 rule 6) ---
describe("cookie extraction with jsonPath and pattern (cloud console identity cookie)", () => {
  const ACCOUNT_PATTERN = "^arn:aws[\\w-]*:[^:]*::(\\d{12}):";
  const identityCookie = (identity: Record<string, string>) =>
    ctxFromUrl("https://console.example.test/", {
      cookies: { "console-userInfo": encodeURIComponent(JSON.stringify(identity)) },
    });
  const accountExtraction = (extra: Partial<Extraction> = {}): Extraction => ({
    type: "cookie",
    key: "console-userInfo",
    jsonPath: "arn",
    pattern: ACCOUNT_PATTERN,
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
    const vars = run(accountExtraction(), identityCookie({ arn: "arn:aws:sts::210987654321:assumed-role/Admin/session" }));
    expect(vars.ACCOUNT_ID).toBe("210987654321");
  });

  test("a pattern without groups gives the whole match", () => {
    const vars = run(
      accountExtraction({ pattern: "\\d{12}" }),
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
        accountExtraction({ pattern: "(?=arn)(\\d+", defaultValue: "unknown" }),
        identityCookie({ arn: "arn:aws:iam::123456789012:user/dev-admin" })
      );
    }).not.toThrow();
    expect(vars.ACCOUNT_ID).toBe("unknown");
    expect(warnSpy).toHaveBeenCalled();
  });
});

// --- Finding 2: web storage extraction (specs/02-extract/storage/**) ---
describe("storage extraction", () => {
  test("reads a flat key from localStorage", () => {
    const vars = run(
      { type: "localStorage", key: "current_environment", targetVariable: "ENV" },
      ctxFromUrl("https://app.io/", { localStorage: { current_environment: "staging-west" } })
    );
    expect(vars.ENV).toBe("staging-west");
  });

  test("reads a key from sessionStorage", () => {
    const vars = run(
      { source: "sessionStorage", key: "active_role", targetVariable: "ROLE" },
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
      run({ type: "localStorage", key: "user_session", jsonPath: "user.organization.tier", targetVariable: "TIER" }, ctx)
        .TIER
    ).toBe("enterprise-sandbox");
    expect(
      run({ type: "localStorage", key: "user_session", jsonPath: "user.roles[1]", targetVariable: "R" }, ctx).R
    ).toBe("dev");
  });

  test("malformed JSON is logged and applies defaultValue", () => {
    const vars = run(
      { type: "localStorage", key: "corrupted_key", jsonPath: "data.id", targetVariable: "ID", defaultValue: "unknown" },
      ctxFromUrl("https://app.io/", { localStorage: { corrupted_key: "not-json-{" } })
    );
    expect(vars.ID).toBe("unknown");
    expect(warnSpy).toHaveBeenCalled();
  });

  test("jsonPath resolving to a non-primitive applies defaultValue", () => {
    const vars = run(
      { type: "localStorage", key: "s", jsonPath: "user", targetVariable: "U", defaultValue: "none" },
      ctxFromUrl("https://app.io/", { localStorage: { s: '{"user":{"a":1}}' } })
    );
    expect(vars.U).toBe("none");
  });

  test("missing storage key applies defaultValue", () => {
    const vars = run(
      { type: "sessionStorage", key: "env", targetVariable: "E", defaultValue: "fallback-env" },
      ctxFromUrl("https://app.io/")
    );
    expect(vars.E).toBe("fallback-env");
  });
});

// --- Finding 2: URL extraction (specs/02-extract/url/**) ---
describe("url extraction", () => {
  const url = "https://alpha.internal.net:3000/orgs/engineering/settings#security";

  test.each([
    ["hostname", "alpha.internal.net"],
    ["port", "3000"],
    ["pathname", "/orgs/engineering/settings"],
    ["hash", "#security"],
  ])("extracts %s", (key, expected) => {
    const vars = run({ type: "url", key, targetVariable: "V" }, ctxFromUrl(url));
    expect(vars.V).toBe(expected);
  });

  test("key defaults to hostname", () => {
    expect(run({ type: "url", targetVariable: "H" }, ctxFromUrl(url)).H).toBe("alpha.internal.net");
  });

  test("works with an IP address host and port", () => {
    const ctx = ctxFromUrl("http://10.0.0.5:8080/admin/My%20Page#top%20section");
    expect(run({ type: "url", key: "hostname", targetVariable: "H" }, ctx).H).toBe("10.0.0.5");
    expect(run({ type: "url", key: "port", targetVariable: "P" }, ctx).P).toBe("8080");
    expect(run({ type: "url", key: "pathname", targetVariable: "PATH" }, ctx).PATH).toBe("/admin/My Page");
    expect(run({ type: "url", key: "hash", targetVariable: "HASH" }, ctx).HASH).toBe("#top section");
    expect(
      run({ type: "url", key: "hostname", pattern: "^10\\.0\\.0\\.(\\d+)$", targetVariable: "NODE" }, ctx).NODE
    ).toBe("5");
  });

  test("decodes path and hash", () => {
    const ctx = ctxFromUrl("https://x.io/a%20b#c%20d");
    expect(run({ type: "url", key: "pathname", targetVariable: "P" }, ctx).P).toBe("/a b");
    expect(run({ type: "url", key: "hash", targetVariable: "H" }, ctx).H).toBe("#c d");
  });

  test("a URL without a fragment (or with an empty one) gives undefined for hash, never an empty string", () => {
    for (const u of ["https://x.io/", "https://x.io/#", "http://127.0.0.1:4100/p?q=1"]) {
      const vars = run({ type: "url", key: "hash", targetVariable: "H" }, ctxFromUrl(u));
      expect("H" in vars).toBe(true);
      expect(vars.H).toBeUndefined();
    }
  });

  test("an empty or missing fragment applies the hash defaultValue", () => {
    for (const u of ["https://x.io/#", "http://127.0.0.1:4100/"]) {
      const vars = run({ type: "url", key: "hash", targetVariable: "H", defaultValue: "fallback" }, ctxFromUrl(u));
      expect(vars.H).toBe("fallback");
    }
  });

  test("missing port applies defaultValue", () => {
    const vars = run({ type: "url", key: "port", targetVariable: "P", defaultValue: "443" }, ctxFromUrl("https://x.io/"));
    expect(vars.P).toBe("443");
  });

  test("regex capture on hostname", () => {
    const vars = run(
      { type: "url", key: "hostname", pattern: "^([a-z0-9-]+)\\.service\\.com$", targetVariable: "SUB" },
      ctxFromUrl("https://billing-uat.service.com/dashboard")
    );
    expect(vars.SUB).toBe("billing-uat");
  });

  test("regex capture defaults to href when key omitted", () => {
    const vars = run(
      { type: "url", pattern: "^https:\\/\\/cloud\\.io\\/tenants\\/([^\\/]+)", targetVariable: "TENANT" },
      ctxFromUrl("https://cloud.io/tenants/acme-corp/deployments/dep-9821")
    );
    expect(vars.TENANT).toBe("acme-corp");
  });

  test("non-matching regex applies defaultValue", () => {
    const vars = run(
      { type: "url", key: "hostname", pattern: "^nope-(\\w+)$", targetVariable: "X", defaultValue: "dflt" },
      ctxFromUrl("https://x.io/")
    );
    expect(vars.X).toBe("dflt");
  });
});

describe("unknown extraction types", () => {
  test("log a warning and apply defaultValue", () => {
    const vars = run({ type: "bogus", targetVariable: "X", defaultValue: "d" }, ctxFromUrl("https://x.io/"));
    expect(vars.X).toBe("d");
    expect(warnSpy).toHaveBeenCalled();
  });
});
