import { describe, expect, test } from "bun:test";
import type { Extraction } from "../../schema/configuration";
import type { PageEvaluationContext } from "../context/page-context";
import { evaluateTabContext, type TabContextDraft } from "./tab-context";

describe("specs/06-user-interface/tab-context/spec.md", () => {
  const dummyReader = {
    metaName: () => null,
    metaProperty: () => null,
    cookie: (k: string) => (k === "session" ? "s123" : null),
    localStorage: (k: string) => (k === "tenant" ? "acme" : null),
    sessionStorage: (k: string) => (k === "role" ? "admin" : null),
  };

  const createMockCtx = (urlStr: string): PageEvaluationContext => {
    const u = new URL(urlStr);
    return {
      href: u.href,
      hostname: u.hostname,
      pathname: u.pathname,
      search: u.search,
      port: u.port,
      data: dummyReader,
    };
  };

  test("returns ready with extracted and transformed variables when trigger matches", () => {
    const ctx = createMockCtx("http://state.labeler.test/?local.tenant=acme");
    const draft: TabContextDraft = {
      triggers: [{ type: "domain", pattern: "state.labeler.test", matchType: "exact" }],
      extractions: [
        { type: "localStorage", key: "tenant", targetVariable: "TENANT" },
        { type: "localStorage", key: "debug", targetVariable: "DEBUG" },
      ],
      transformations: [
        { id: "t1", operation: "to-upper", sourceVariable: "TENANT", targetVariable: "UPPER_TENANT" },
      ],
    };

    const res = evaluateTabContext(draft, ctx, 42);
    expect(res.state).toBe("ready");
    expect(res.requestId).toBe(42);
    expect(res.variables).toEqual([
      { name: "TENANT", state: "value", value: "acme" },
      { name: "DEBUG", state: "missing", reason: 'No localStorage key "debug".' },
      { name: "UPPER_TENANT", state: "value", value: "ACME" },
    ]);
  });

  test("returns no-match and reads no storage when trigger does not match", () => {
    let storageRead = false;
    const ctx: PageEvaluationContext = {
      href: "http://other.labeler.test/",
      hostname: "other.labeler.test",
      pathname: "/",
      search: "",
      port: "",
      data: {
        metaName: () => {
          storageRead = true;
          return null;
        },
        metaProperty: () => {
          storageRead = true;
          return null;
        },
        cookie: () => {
          storageRead = true;
          return null;
        },
        localStorage: () => {
          storageRead = true;
          return null;
        },
        sessionStorage: () => {
          storageRead = true;
          return null;
        },
      },
    };

    const draft: TabContextDraft = {
      triggers: [{ type: "domain", pattern: "state.labeler.test", matchType: "exact" }],
      extractions: [
        { type: "localStorage", key: "tenant", targetVariable: "TENANT" },
        { type: "meta", key: "user-login", targetVariable: "USER" },
        { type: "meta", key: "og:site_name", metaAttribute: "property", targetVariable: "SITE" } as Extraction,
      ],
    };

    const res = evaluateTabContext(draft, ctx, 1);
    expect(res.state).toBe("no-match");
    expect(res.variables).toBeUndefined();
    expect(storageRead).toBe(false);
  });

  test("missing transformation input explains that input is missing", () => {
    const ctx = createMockCtx("http://state.labeler.test/");
    const draft: TabContextDraft = {
      triggers: [{ type: "domain", pattern: "state.labeler.test", matchType: "exact" }],
      extractions: [
        { type: "localStorage", key: "debug", targetVariable: "DEBUG" },
      ],
      transformations: [
        { id: "t1", operation: "base64-decode", sourceVariable: "DEBUG", targetVariable: "DECODED" },
      ],
    };

    const res = evaluateTabContext(draft, ctx, 2);
    expect(res.state).toBe("ready");
    expect(res.variables).toEqual([
      { name: "DEBUG", state: "missing", reason: 'No localStorage key "debug".' },
      { name: "DECODED", state: "missing", reason: "Input variable $DEBUG is missing." },
    ]);
  });

  test("failing transformation explains that step cleared the value", () => {
    const ctx = createMockCtx("http://state.labeler.test/");
    const draft: TabContextDraft = {
      triggers: [{ type: "domain", pattern: "state.labeler.test", matchType: "exact" }],
      extractions: [
        { type: "localStorage", key: "invalid", targetVariable: "INVALID_B64", defaultValue: "invalid!b64" },
      ],
      transformations: [
        { id: "t2", operation: "base64-decode", sourceVariable: "INVALID_B64", targetVariable: "DECODED" },
      ],
    };

    const res = evaluateTabContext(draft, ctx, 3);
    expect(res.state).toBe("ready");
    expect(res.variables?.[1].name).toBe("DECODED");
    expect(res.variables?.[1].state).toBe("missing");
    expect(res.variables?.[1].reason).toBe("Step t2 (base64-decode) cleared the value.");
  });
});
