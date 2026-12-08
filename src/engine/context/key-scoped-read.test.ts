import { describe, expect, it, mock } from "bun:test";
import type { Configuration } from "../../schema/configuration";
import type { Label } from "../../schema/labeler-rules";
import { getActiveBanners, getActiveTabActions } from "../pipeline/pipeline-evaluator";
import { createPageDataReader, findCookie, getCurrentPageContext, recordPageData, type PageDataSources } from "./page-context";

/**
 * Key-scoped access (specs/02-extract/spec.md rule 6, ticket 03). Spies stand in for
 * `getItem` and the `document.cookie` getter, so the tests see each read.
 */
function spySources(
  local: Record<string, string> = {},
  session: Record<string, string> = {},
  cookie = ""
) {
  const localGet = mock((k: string) => (k in local ? local[k] : null));
  const sessionGet = mock((k: string) => (k in session ? session[k] : null));
  const cookieGet = mock(() => cookie);
  const sources: PageDataSources = {
    cookieString: cookieGet,
    localStorage: () => ({ getItem: localGet }),
    sessionStorage: () => ({ getItem: sessionGet }),
  };
  return { sources, localGet, sessionGet, cookieGet };
}

/** One evaluation, as the content script runs it: banners and tab actions share one context. */
function evaluate(configs: (Configuration | Label)[], sources: PageDataSources, href = "https://app.example.com/") {
  const ctx = getCurrentPageContext(sources);
  const u = new URL(href);
  Object.assign(ctx, { href: u.href, hostname: u.hostname, pathname: u.pathname, search: u.search, port: u.port });
  return { banners: getActiveBanners(configs, ctx), tabs: getActiveTabActions(configs, ctx) };
}

const trigger = (value = "app.example.com") => [{ type: "domain" as const, pattern: value, matchType: "exact" as const }];

function config(partial: Partial<Configuration>): Configuration {
  return {
    id: "c1",
    name: "C1",
    isActive: true,
    triggers: trigger(),
    extractions: [],
    transformations: [],
    actions: [],
    ...partial,
  } as Configuration;
}

describe("key-scoped reads", () => {
  it("reads no cookie and no storage when no configuration uses them", () => {
    const { sources, localGet, sessionGet, cookieGet } = spySources({ tenant: "acme" }, { r: "x" }, "a=1");
    const out = evaluate(
      [config({ actions: [{ type: "banner", text: "Hello" } as Configuration["actions"][number]] })],
      sources
    );
    expect(out.banners[0].text).toBe("Hello");
    expect(localGet).not.toHaveBeenCalled();
    expect(sessionGet).not.toHaveBeenCalled();
    expect(cookieGet).not.toHaveBeenCalled();
  });

  it("calls getItem only for the referenced key, once per evaluation", () => {
    const { sources, localGet, sessionGet, cookieGet } = spySources({ tenant: "acme", auth_token: "secret" });
    const c = config({
      extractions: [{ type: "localStorage", key: "tenant", targetVariable: "T" } as Configuration["extractions"][number]],
      actions: [
        { type: "banner", text: "T {{$T}}" },
        { type: "tab_title", text: "{{$T}}" },
      ] as Configuration["actions"],
    });
    const out = evaluate([c], sources);
    expect(out.banners[0].text).toBe("T acme");
    expect(out.tabs[0].text).toBe("acme");
    expect(localGet).toHaveBeenCalledTimes(1);
    expect(localGet).toHaveBeenCalledWith("tenant");
    expect(sessionGet).not.toHaveBeenCalled();
    expect(cookieGet).not.toHaveBeenCalled();
  });

  it("reads nothing for a configuration whose trigger does not match", () => {
    const { sources, localGet, cookieGet } = spySources({ tenant: "acme" }, {}, "env=prod");
    const c = config({
      triggers: trigger("other.example.com"),
      extractions: [
        { type: "cookie", key: "env", targetVariable: "E" },
        { type: "localStorage", key: "tenant", targetVariable: "T" },
      ] as Configuration["extractions"],
      actions: [{ type: "banner", text: "{{$E}}" }] as Configuration["actions"],
    });
    expect(evaluate([c], sources).banners).toEqual([]);
    expect(localGet).not.toHaveBeenCalled();
    expect(cookieGet).not.toHaveBeenCalled();
  });

  it("reads legacy rule keys to decide the match (the one exception)", () => {
    const { sources, cookieGet } = spySources({}, {}, "env=prod; other=1");
    const label: Label = {
      id: "l1",
      name: "Legacy",
      isActive: true,
      rules: [{ dataSource: "cookie", accessor: "env", operator: "=", value: "prod" }],
      uiLabels: { banners: [] },
    } as unknown as Label;
    evaluate([label], sources);
    expect(cookieGet).toHaveBeenCalled();
  });

  it("reads only the keys in legacy template and accessor content", () => {
    const { sources, localGet, sessionGet } = spySources({ y: "why", z: "zed" }, { s: "ess" }, "x=ex; q=1");
    const label = {
      id: "l1",
      name: "Legacy",
      isActive: true,
      rules: [{ dataSource: "hostname", accessor: "", operator: "=", value: "app.example.com" }],
      uiLabels: {
        banners: [
          {
            type: "top_banner",
            color: "red",
            opacity: 1,
            content: { type: "template", template: "{{cookie.x}} / {{localStorage.y}}" },
          },
          {
            type: "bottom_banner",
            color: "red",
            opacity: 1,
            content: { type: "accessor", path: "sessionStorage.s" },
          },
        ],
      },
    } as unknown as Label;
    const out = evaluate([label], sources);
    expect(out.banners.map((b) => b.text)).toEqual(["ex / why", "ess"]);
    expect(localGet.mock.calls).toEqual([["y"]]);
    expect(sessionGet.mock.calls).toEqual([["s"]]);
  });

  it("gives the defaultValue when getItem throws, with no error", () => {
    const sources: PageDataSources = {
      cookieString: () => {
        throw new Error("blocked");
      },
      localStorage: () => ({
        getItem: () => {
          throw new DOMException("denied", "SecurityError");
        },
      }),
      sessionStorage: () => {
        throw new DOMException("denied", "SecurityError");
      },
    };
    const c = config({
      extractions: [
        { type: "localStorage", key: "env", targetVariable: "E", defaultValue: "fallback" },
        { type: "sessionStorage", key: "r", targetVariable: "R", defaultValue: "guest" },
        { type: "cookie", key: "c", targetVariable: "C", defaultValue: "std" },
      ] as Configuration["extractions"],
      actions: [{ type: "banner", text: "{{$E}} {{$R}} {{$C}}" }] as Configuration["actions"],
    });
    expect(() => evaluate([c], sources)).not.toThrow();
    expect(evaluate([c], sources).banners[0].text).toBe("fallback guest std");
  });
});

describe("createPageDataReader", () => {
  it("caches each key for the life of the reader only", () => {
    const { sources, localGet } = spySources({ a: "1" });
    const reader = createPageDataReader(sources);
    expect(reader.localStorage("a")).toBe("1");
    expect(reader.localStorage("a")).toBe("1");
    expect(reader.localStorage("missing")).toBeNull();
    expect(localGet).toHaveBeenCalledTimes(2);
    expect(reader.cached("localStorage", "a")).toBe("1");
    expect(reader.cached("localStorage", "missing")).toBeNull();
    expect(reader.cached("localStorage", "never")).toBeUndefined();
    createPageDataReader(sources).localStorage("a");
    expect(localGet).toHaveBeenCalledTimes(3);
  });
});

describe("findCookie", () => {
  it("returns only the requested cookie, last occurrence wins", () => {
    expect(findCookie("a=1; b=x=y; a=2", "a")).toBe("2");
    expect(findCookie("a=1; b=x=y", "b")).toBe("x=y");
    expect(findCookie("flag; a=1", "flag")).toBe("");
    expect(findCookie("a=1", "ab")).toBeNull();
    expect(findCookie("", "a")).toBeNull();
  });
});

describe("recordPageData", () => {
  it("reads own keys only", () => {
    const r = recordPageData({ cookies: { a: "1" } });
    expect(r.cookie("a")).toBe("1");
    expect(r.cookie("toString")).toBeNull();
    expect(r.localStorage("a")).toBeNull();
  });
});

describe("key-scoped meta reads (specs/02-extract/meta-tag rule 5)", () => {
  /** A head spy: records each selector and serves name elements from a record. */
  function metaSources(metas: Record<string, string>) {
    const selectors: string[] = [];
    const head = {
      querySelectorAll: (selector: string) => {
        selectors.push(selector);
        const m = /^meta\[name="(.*)"\]$/.exec(selector);
        const key = m?.[1];
        return key !== undefined && key in metas
          ? [{ getAttribute: (a: string) => (a === "name" ? key : a === "content" ? metas[key] : null) }]
          : [];
      },
    } as unknown as Pick<ParentNode, "querySelectorAll">;
    const sources: PageDataSources = { ...spySources().sources, head: () => head };
    return { sources, selectors };
  }
  const metaConfig = (patch: Partial<Configuration> = {}) =>
    config({
      extractions: [{ type: "meta", key: "user-login", targetVariable: "U" }],
      actions: [
        { type: "banner", position: "top", text: "{{$U}}" },
        { type: "tab_title", mode: "prefix", text: "{{$U}} " },
      ] as Configuration["actions"],
      ...patch,
    });

  it("reads only the referenced meta key, once per evaluation", () => {
    const { sources, selectors } = metaSources({ "user-login": "octocat", "csrf-token": "secret" });
    evaluate([metaConfig()], sources);
    expect(selectors).toEqual(['meta[name="user-login"]']);
  });

  it("reads no meta element when no configuration uses one, or the trigger does not match", () => {
    const none = metaSources({ "user-login": "octocat" });
    evaluate([config({ extractions: [{ type: "cookie", key: "x", targetVariable: "X" }] })], none.sources);
    expect(none.selectors).toEqual([]);
    const other = metaSources({ "user-login": "octocat" });
    evaluate([metaConfig({ triggers: trigger("other.example.com") })], other.sources);
    expect(other.selectors).toEqual([]);
  });
});
