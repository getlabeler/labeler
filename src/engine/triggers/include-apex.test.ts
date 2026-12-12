import { describe, expect, test } from "bun:test";
import { evaluateTrigger } from "./trigger-evaluator";
import { urlContextFromUrl } from "../pipeline/pipeline-evaluator";
import type { PageEvaluationContext } from "../context/page-context";
import { triggerSchema } from "../../schema/configuration";

const at = (url: string) => urlContextFromUrl(url) as PageEvaluationContext;
const hostTrig = (pattern: string, includeSubdomains?: boolean) =>
  triggerSchema.parse({
    type: "host",
    pattern,
    ...(includeSubdomains !== undefined ? { includeSubdomains } : {}),
  });

describe("subdomains spec: includeSubdomains and wildcard host matching", () => {
  test("the schema keeps includeSubdomains", () => {
    const t = hostTrig("example.com", true);
    expect(t.type === "host" && t.includeSubdomains).toBe(true);
  });

  test("*.example.com matches subdomains only (never the apex)", () => {
    const t = hostTrig("*.example.com");
    expect(evaluateTrigger(t, at("https://example.com/"))).toBe(false);
    expect(evaluateTrigger(t, at("https://dev.example.com/"))).toBe(true);
    expect(evaluateTrigger(t, at("https://a.b.example.com/"))).toBe(true);
  });

  test("includeSubdomains: true matches the apex and every subdomain, with or without a port", () => {
    const t = hostTrig("example.com", true);
    for (const url of [
      "https://example.com/",
      "https://EXAMPLE.com:8443/",
      "https://dev.example.com/",
      "https://a.b.example.com:4100/",
    ]) {
      expect(evaluateTrigger(t, at(url))).toBe(true);
    }
  });

  test("includeSubdomains never matches a different domain, a look-alike or an IP host", () => {
    const t = hostTrig("example.com", true);
    for (const url of [
      "https://notexample.com/",
      "https://example.com.evil.test/",
      "http://10.0.0.5:3000/",
      "http://localhost:4100/",
    ]) {
      expect(evaluateTrigger(t, at(url))).toBe(false);
    }
  });

  test("a pattern port still applies to the apex and subdomains", () => {
    const t = hostTrig("example.com:4100", true);
    expect(evaluateTrigger(t, at("http://example.com:4100/"))).toBe(true);
    expect(evaluateTrigger(t, at("http://sub.example.com:4100/"))).toBe(true);
    expect(evaluateTrigger(t, at("http://example.com:4200/"))).toBe(false);
  });

  test("includeSubdomains never matches partial IP suffixes", () => {
    expect(evaluateTrigger(hostTrig("0.0.1", true), at("http://10.0.0.1/"))).toBe(false);
    expect(evaluateTrigger(hostTrig("0.0.1", true), at("http://10.0.0.1:3000/"))).toBe(false);
  });

  test("prefix glob pr-*.example.com matches matching prefixes and not apex", () => {
    const t = hostTrig("pr-*.example.com");
    expect(evaluateTrigger(t, at("https://example.com/"))).toBe(false);
    expect(evaluateTrigger(t, at("https://pr-12.example.com/"))).toBe(true);
  });
});
