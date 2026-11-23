import { describe, expect, test } from "bun:test";
import { evaluateTrigger } from "./trigger-evaluator";
import { urlContextFromUrl } from "../pipeline/pipeline-evaluator";
import type { PageEvaluationContext } from "../context/page-context";
import { triggerSchema } from "../../schema/configuration";

const at = (url: string) => urlContextFromUrl(url) as PageEvaluationContext;
const trig = (extra: Record<string, unknown>) =>
  triggerSchema.parse({ type: "domain", pattern: "*.example.com", matchType: "subdomain", ...extra });

describe("subdomains spec: Apex Domain Policy (includeApex)", () => {
  test("the schema keeps includeApex", () => {
    expect(trig({ includeApex: true }).includeApex).toBe(true);
  });
  test("default false: *.example.com does not match the apex", () => {
    expect(evaluateTrigger(trig({}), at("https://example.com/"))).toBe(false);
    expect(evaluateTrigger(trig({}), at("https://dev.example.com/"))).toBe(true);
  });
  test("includeApex true matches the apex and every subdomain, with or without a port", () => {
    const t = trig({ includeApex: true });
    for (const url of ["https://example.com/", "https://EXAMPLE.com:8443/", "https://dev.example.com/", "https://a.b.example.com:4100/"]) {
      expect(evaluateTrigger(t, at(url))).toBe(true);
    }
  });
  test("includeApex never matches a different domain, a look-alike or an IP host", () => {
    const t = trig({ includeApex: true });
    for (const url of ["https://notexample.com/", "https://example.com.evil.test/", "http://10.0.0.5:3000/", "http://localhost:4100/"]) {
      expect(evaluateTrigger(t, at(url))).toBe(false);
    }
  });
  test("a pattern port still applies to the apex", () => {
    const t = trig({ pattern: "*.example.com:4100", includeApex: true });
    expect(evaluateTrigger(t, at("http://example.com:4100/"))).toBe(true);
    expect(evaluateTrigger(t, at("http://example.com:4200/"))).toBe(false);
  });
  test("includeApex never applies to IP hosts", () => {
    expect(evaluateTrigger(trig({ pattern: "*.10.0.0.1", includeApex: true }), at("http://10.0.0.1/"))).toBe(false);
    expect(evaluateTrigger(trig({ pattern: "*.10.0.0.1", includeApex: true }), at("http://10.0.0.1:3000/"))).toBe(false);
  });
  test("the legacy wildcard type behaves the same", () => {
    const t = triggerSchema.parse({ type: "wildcard", pattern: "*.example.com", includeApex: true });
    expect(evaluateTrigger(t, at("https://example.com/"))).toBe(true);
  });
  test("includeApex has no effect without a leading *.", () => {
    const t = trig({ pattern: "pr-*.example.com", includeApex: true });
    expect(evaluateTrigger(t, at("https://example.com/"))).toBe(false);
    expect(evaluateTrigger(t, at("https://pr-12.example.com/"))).toBe(true);
  });
});
