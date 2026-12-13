import { describe, expect, test } from "bun:test";
import type { PageEvaluationContext } from "../context/page-context";
import { evaluateTabContext, type TabContextDraft } from "./tab-context";

describe("specs/06-user-interface/tab-context/spec.md", () => {
  const dummyReader = {
    metaName: () => null,
      title: () => null,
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
      triggers: [{ type: "host", pattern: "state.labeler.test" }],
      extractions: [
        { type: "local-storage", key: "tenant", targetVariable: "TENANT" },
        { type: "local-storage", key: "debug", targetVariable: "DEBUG" },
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
        title: () => {
          storageRead = true;
          return null;
        },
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
      triggers: [{ type: "host", pattern: "state.labeler.test" }],
      extractions: [
        { type: "local-storage", key: "tenant", targetVariable: "TENANT" },
        { type: "meta", key: "user-login", targetVariable: "USER" },
        { type: "meta", key: "og:site_name", attribute: "property", targetVariable: "SITE" },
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
      triggers: [{ type: "host", pattern: "state.labeler.test" }],
      extractions: [{ type: "local-storage", key: "debug", targetVariable: "DEBUG" }],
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
      triggers: [{ type: "host", pattern: "state.labeler.test" }],
      extractions: [
        { type: "local-storage", key: "invalid", targetVariable: "INVALID_B64", defaultValue: "invalid!b64" },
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

  describe("step inputs (rule 3)", () => {
    test("each step reports its own input, not the final value of the variable", () => {
      const ctx = createMockCtx("http://state.labeler.test/?role=admin");
      const draft: TabContextDraft = {
        triggers: [{ type: "host", pattern: "state.labeler.test" }],
        extractions: [{ type: "query", key: "role", targetVariable: "ROLE" }],
        transformations: [
          { id: "t1", operation: "to-upper", sourceVariable: "ROLE" },
          { id: "t2", operation: "lookup", sourceVariable: "ROLE", map: { ADMIN: "Administrator" } },
        ],
      };

      const res = evaluateTabContext(draft, ctx, 10);
      expect(res.variables).toEqual([{ name: "ROLE", state: "value", value: "Administrator" }]);
      expect(res.steps).toEqual([
        { id: "t1", input: "value", value: "admin" },
        { id: "t2", input: "value", value: "ADMIN" },
      ]);
    });

    test("an empty input is empty and a missing input is missing, with no value", () => {
      const ctx = createMockCtx("http://state.labeler.test/?blank=");
      const draft: TabContextDraft = {
        triggers: [{ type: "host", pattern: "state.labeler.test" }],
        extractions: [
          { type: "query", key: "blank", targetVariable: "BLANK" },
          { type: "local-storage", key: "debug", targetVariable: "DEBUG" },
        ],
        transformations: [
          { id: "e", operation: "lookup", sourceVariable: "BLANK", map: {} },
          { id: "m", operation: "lookup", sourceVariable: "DEBUG", map: {}, default: "x" },
        ],
      };

      const res = evaluateTabContext(draft, ctx, 11);
      expect(res.steps).toEqual([
        { id: "e", input: "empty" },
        { id: "m", input: "missing" },
      ]);
    });

    test("no-match sends no step inputs", () => {
      const ctx = createMockCtx("http://state.labeler.test/?role=admin");
      const res = evaluateTabContext(
        {
          triggers: [{ type: "host", pattern: "other.labeler.test" }],
          extractions: [{ type: "query", key: "role", targetVariable: "ROLE" }],
          transformations: [{ id: "t1", operation: "lookup", sourceVariable: "ROLE", map: {} }],
        },
        ctx,
        12
      );
      expect(res.state).toBe("no-match");
      expect(res.steps).toBeUndefined();
    });
  });
});
