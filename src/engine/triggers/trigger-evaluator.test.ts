import { describe, it, expect } from "bun:test";
import {
  matchDomainTrigger,
  evaluateTrigger,
} from "./trigger-evaluator";
import type { PageEvaluationContext } from "../context/page-context";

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
