import { describe, expect, test } from "bun:test";
import { compilePattern } from "./compile-pattern";
import { matchRegexTrigger } from "../triggers";
import { executeExtractions } from "../extractions";
import type { PageEvaluationContext } from "../context/page-context";
import { urlContextFromUrl } from "../pipeline";

function ok(pattern: string, flags = "") {
  const r = compilePattern(pattern, flags);
  if (!r.ok) throw new Error(r.reason);
  return r.matcher;
}

describe("compilePattern: accepted", () => {
  test("named and numbered groups", () => {
    const m = ok("^(?<sub>[a-z0-9-]+)\\.(com)$").exec("app.com");
    expect(m?.named.sub).toBe("app");
    expect(m?.groups).toEqual(["app", "com"]);
  });
  test("a group that did not take part is undefined, never empty", () => {
    const m = ok("a(b)?c").exec("ac");
    expect(m?.groups[0]).toBeUndefined();
  });
  test("a named group that did not take part is undefined, never empty", () => {
    const m = ok("a(?<val>b)?c").exec("ac");
    expect(m?.named.val).toBeUndefined();
    expect(ok("a(?<val>b)?c").exec("abc")?.named.val).toBe("b");
  });
  test("flags i, m, s, u and g", () => {
    expect(ok("ABC", "i").test("abc")).toBe(true);
    expect(ok("^b$", "m").test("a\nb\nc")).toBe(true);
    expect(ok("a.b", "s").test("a\nb")).toBe(true);
    expect(ok("a.b").test("a\nb")).toBe(false);
    expect(ok("\\p{L}+", "u").test("é")).toBe(true);
    expect(ok("a", "g").global).toBe(true);
  });
  test("IP hosts and ports", () => {
    expect(ok("^10\\.0\\.0\\.\\d+:3000$").test("10.0.0.5:3000")).toBe(true);
    expect(ok("^\\[::1\\]:8080$").test("[::1]:8080")).toBe(true);
  });
});

describe("compilePattern: rejected", () => {
  const rejected: [string, string, RegExp][] = [
    ["(", "", /closing/i],
    ["(?=a)", "", /lookahead/i],
    ["(?!a)", "", /lookahead/i],
    ["(?<=a)b", "", /lookbehind/i],
    ["(?<!a)b", "", /lookbehind/i],
    ["(a)\\1", "", /backreference/i],
    ["(?<x>a)\\k<x>", "", /backreference/i],
    ["a", "y", /not supported/],
    ["a", "ii", /repeated/],
    ["a", "x", /not supported/],
  ];
  for (const [p, f, re] of rejected) {
    test(`${p} /${f}`, () => {
      const r = compilePattern(p, f);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.reason).toMatch(re);
    });
  }
  test("never throws", () => {
    expect(() => compilePattern("[", "zz")).not.toThrow();
  });
});

describe("linear time", () => {
  test("(a+)+$ on 10,000 a then ! finishes under 100 ms", () => {
    const input = "a".repeat(10_000) + "!";
    const m = ok("(a+)+$");
    const t0 = performance.now();
    expect(m.test(input)).toBe(false);
    expect(performance.now() - t0).toBeLessThan(100);
  });
});

const ctx = (host: string, extra: Partial<PageEvaluationContext> = {}): PageEvaluationContext =>
  ({ hostname: host, pathname: "/", search: "", href: `http://${host}/`, ...extra }) as PageEvaluationContext;

describe("callers fail safely", () => {
  test("rejected trigger patterns do not match", () => {
    expect(matchRegexTrigger("(?=a)", ctx("app.test"), "url")).toBe(false);
    expect(matchRegexTrigger("(a)\\1", ctx("app.test"), "host")).toBe(false);
  });
  test("ReDoS trigger finishes fast", () => {
    const t0 = performance.now();
    matchRegexTrigger("(a+)+$", ctx("x.test", { pathname: "/" + "a".repeat(10_000) + "!" }), "path");
    expect(performance.now() - t0).toBeLessThan(100);
  });
  test("IP host with port still matches a regex trigger", () => {
    expect(matchRegexTrigger("^10\\.0\\.0\\.5$", ctx("10.0.0.5"), "host")).toBe(true);
    expect(matchRegexTrigger(":3000/", ctx("10.0.0.5:3000", { href: "http://10.0.0.5:3000/" }), "url")).toBe(true);
  });
  test("IP hosts and localhost with ports, from real page URLs", () => {
    const ip = urlContextFromUrl("http://10.0.0.5:3000/app") as PageEvaluationContext;
    expect(matchRegexTrigger("^10\\.0\\.0\\.5$", ip, "host")).toBe(true);
    expect(matchRegexTrigger("^10\\.0\\.0\\.6$", ip, "host")).toBe(false);
    expect(matchRegexTrigger("^http://10\\.0\\.0\\.5:3000/app", ip, "url")).toBe(true);
    expect(matchRegexTrigger("10\\.0\\.0\\.5:4000", ip, "url")).toBe(false);
    const local = urlContextFromUrl("http://localhost:4100/x") as PageEvaluationContext;
    expect(matchRegexTrigger("^localhost$", local, "host")).toBe(true);
    expect(matchRegexTrigger("localhost:4100/x", local, "url")).toBe(true);
  });
  test("an extraction group that did not take part stays undefined, never empty", () => {
    const run = (host: string) =>
      executeExtractions(
        [
          {
            type: "url",
            part: "hostname",
            capture: { pattern: "^app(?:-([a-z]+))?\\.test$" },
            targetVariable: "ENV",
          },
        ],
        ctx(host)
      );
    const missing = run("app.test");
    expect("ENV" in missing).toBe(true);
    expect(missing.ENV).toBeUndefined();
    expect(run("app-qa.test").ENV).toBe("qa");
  });
  test("rejected extraction pattern gives undefined or defaultValue", () => {
    const v = executeExtractions(
      [
        { type: "url", part: "hostname", capture: { pattern: "(?<=a)b" }, targetVariable: "A" },
        { type: "url", part: "hostname", capture: { pattern: "(a)\\1" }, targetVariable: "B", defaultValue: "dflt" },
      ],
      ctx("app.test")
    );
    expect(v.A).toBeUndefined();
    expect(v.B).toBe("dflt");
  });
});
