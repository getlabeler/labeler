import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { applyPatternCapture, selectCapture } from "./pattern-capture";
import type { PatternMatch } from "../regex";

let warnSpy: ReturnType<typeof spyOn>;
beforeEach(() => {
  warnSpy = spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  warnSpy.mockRestore();
});

describe("selectCapture", () => {
  const sampleMatch: PatternMatch = {
    match: "/tenants/acme-corp/deployments/dep-9821",
    index: 16,
    groups: ["acme-corp", "dep-9821"],
    named: { tenant: "acme-corp", dep: "dep-9821" },
  };

  test("defaults to group 1 when the pattern has capture groups", () => {
    expect(selectCapture(sampleMatch)).toBe("acme-corp");
    expect(selectCapture(sampleMatch, undefined)).toBe("acme-corp");
  });

  test("defaults to the whole match when the pattern has no capture groups", () => {
    const noGroups: PatternMatch = { match: "12345", index: 0, groups: [], named: {} };
    expect(selectCapture(noGroups)).toBe("12345");
  });

  test("group 0 returns the whole match even when groups exist", () => {
    expect(selectCapture(sampleMatch, 0)).toBe("/tenants/acme-corp/deployments/dep-9821");
  });

  test("numeric group 1 and 2 select the corresponding positional groups", () => {
    expect(selectCapture(sampleMatch, 1)).toBe("acme-corp");
    expect(selectCapture(sampleMatch, 2)).toBe("dep-9821");
  });

  test("out-of-range numeric group returns undefined", () => {
    expect(selectCapture(sampleMatch, 3)).toBeUndefined();
    expect(selectCapture(sampleMatch, 99)).toBeUndefined();
  });

  test("invalid runtime numeric group (negative, float, NaN) returns undefined safely", () => {
    expect(selectCapture(sampleMatch, -1)).toBeUndefined();
    expect(selectCapture(sampleMatch, 1.5)).toBeUndefined();
    expect(selectCapture(sampleMatch, Number.NaN)).toBeUndefined();
  });

  test("string group selects a named capture group", () => {
    expect(selectCapture(sampleMatch, "tenant")).toBe("acme-corp");
    expect(selectCapture(sampleMatch, "dep")).toBe("dep-9821");
  });

  test("unknown named group returns undefined", () => {
    expect(selectCapture(sampleMatch, "missing")).toBeUndefined();
  });

  test("prototype property names in named group do not leak Object.prototype properties", () => {
    expect(selectCapture(sampleMatch, "toString")).toBeUndefined();
    expect(selectCapture(sampleMatch, "constructor")).toBeUndefined();
    expect(selectCapture(sampleMatch, "__proto__")).toBeUndefined();
    expect(selectCapture(sampleMatch, "valueOf")).toBeUndefined();
  });

  test("malformed runtime group (empty string, null, object) fails closed to undefined", () => {
    expect(selectCapture(sampleMatch, "")).toBeUndefined();
    expect(selectCapture(sampleMatch, null as unknown as string)).toBeUndefined();
    expect(selectCapture(sampleMatch, {} as unknown as string)).toBeUndefined();
  });

  test("non-participating groups return undefined, while matched empty strings return ''", () => {
    const partial: PatternMatch = {
      match: "a:",
      index: 0,
      groups: ["", undefined],
      named: { empty: "", missing: undefined },
    };
    expect(selectCapture(partial, 1)).toBe("");
    expect(selectCapture(partial, 2)).toBeUndefined();
    expect(selectCapture(partial, "empty")).toBe("");
    expect(selectCapture(partial, "missing")).toBeUndefined();
  });
});

describe("applyPatternCapture", () => {
  test("returns undefined for undefined input without compiling pattern", () => {
    expect(applyPatternCapture(undefined, { pattern: "(" }, "V")).toBeUndefined();
    expect(warnSpy).not.toHaveBeenCalled();
  });

  test("returns value unchanged when capture or pattern is absent or empty", () => {
    expect(applyPatternCapture("raw-value", undefined, "V")).toBe("raw-value");
    expect(applyPatternCapture("raw-value", { pattern: "", group: 2 }, "V")).toBe("raw-value");
  });

  test("supports JS (?<name>...) and RE2 (?P<name>...) named capture groups", () => {
    expect(
      applyPatternCapture(
        "prod/us-east-1",
        { pattern: "(?<env>[^/]+)/(?<region>[^/]+)", group: "region" },
        "REGION"
      )
    ).toBe("us-east-1");
    expect(
      applyPatternCapture(
        "prod/us-east-1",
        { pattern: "(?P<env>[^/]+)/(?P<region>[^/]+)", group: "region" },
        "REGION"
      )
    ).toBe("us-east-1");
  });

  test("supports a named capture group literally named __proto__ without losing it on Object.prototype", () => {
    expect(
      applyPatternCapture("foo", { pattern: "(?<__proto__>foo)", group: "__proto__" }, "PROTO")
    ).toBe("foo");
  });

  test("non-participating optional group returns undefined", () => {
    expect(
      applyPatternCapture(
        "/tenants/acme-corp",
        { pattern: "/tenants/([^/]+)(?:/deployments/([^/?#]+))?", group: 2 },
        "DEP"
      )
    ).toBeUndefined();
    expect(
      applyPatternCapture(
        "/tenants/acme-corp",
        { pattern: "/tenants/(?<tenant>[^/]+)(?:/deployments/(?<dep>[^/?#]+))?", group: "dep" },
        "DEP"
      )
    ).toBeUndefined();
  });

  test("participating group that matches empty string preserves ''", () => {
    expect(applyPatternCapture("prefix-", { pattern: "^prefix-(.*)$", group: 1 }, "V")).toBe("");
    expect(applyPatternCapture("prefix-", { pattern: "^prefix-(?<rest>.*)$", group: "rest" }, "V")).toBe("");
  });

  test("invalid pattern logs a warning without logging the extracted value and returns undefined", () => {
    const secretValue = "super-secret-token-value";
    expect(applyPatternCapture(secretValue, { pattern: "(?=bad)", group: 1 }, "SECRET_VAR")).toBeUndefined();
    expect(warnSpy).toHaveBeenCalledTimes(1);
    const logged = warnSpy.mock.calls[0].map(String).join(" ");
    expect(logged).toContain("SECRET_VAR");
    expect(logged).not.toContain(secretValue);
  });
});
