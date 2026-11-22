import { describe, it, expect } from "bun:test";
import {
  findWinningConfiguration,
  urlContextFromUrl,
  getActiveBanners,
  getActiveTabActions,
} from "./pipeline-evaluator";
import * as engineIndex from "../index";
import * as engineFacade from "../evaluator";
import type { Configuration } from "../../schema/configuration";
import type { Label } from "../../schema/labeler-rules";

const ctx = (url: string) => {
  const c = urlContextFromUrl(url);
  if (!c) throw new Error(`bad url ${url}`);
  return c;
};

const conf = (id: string, triggers: unknown[], extra: Record<string, unknown> = {}) =>
  ({ id, name: id, enabled: true, triggers, actions: [], ...extra }) as unknown as Configuration;

describe("findWinningConfiguration", () => {
  it("is exported from the engine index and the evaluator facade", () => {
    expect(engineIndex.findWinningConfiguration).toBe(findWinningConfiguration);
    expect(engineFacade.findWinningConfiguration).toBe(findWinningConfiguration);
  });

  it("returns the first matching configuration, not a later one", () => {
    const a = conf("a", [{ type: "domain", pattern: "app.labeler.test" }]);
    const b = conf("b", [{ type: "domain", pattern: "app.labeler.test" }]);
    expect(findWinningConfiguration([a, b], ctx("http://app.labeler.test/"))).toBe(a);
  });

  it("returns null when no configuration matches", () => {
    const a = conf("a", [{ type: "domain", pattern: "other.test" }]);
    expect(findWinningConfiguration([a], ctx("http://app.labeler.test/"))).toBeNull();
  });

  it("skips configurations with isActive: false or enabled: false", () => {
    const off1 = conf("off1", [{ type: "domain", pattern: "app.labeler.test" }], { isActive: false });
    const off2 = conf("off2", [{ type: "domain", pattern: "app.labeler.test" }], { enabled: false });
    const on = conf("on", [{ type: "domain", pattern: "app.labeler.test" }]);
    expect(findWinningConfiguration([off1, off2, on], ctx("http://app.labeler.test/"))).toBe(on);
  });

  it("evaluates regex triggers against the URL", () => {
    const re = conf("re", [{ type: "regex", pattern: "^/admin" }]);
    expect(findWinningConfiguration([re], ctx("https://console.example.com/admin/x"))).toBe(re);
    expect(findWinningConfiguration([re], ctx("https://console.example.com/home"))).toBeNull();
  });

  it("evaluates wildcard triggers", () => {
    const wc = conf("wc", [{ type: "wildcard", pattern: "*.example.com" }]);
    expect(findWinningConfiguration([wc], ctx("https://a.example.com/"))).toBe(wc);
    expect(findWinningConfiguration([wc], ctx("https://example.org/"))).toBeNull();
  });

  it("ORs the triggers of one configuration", () => {
    const multi = conf("multi", [
      { type: "domain", pattern: "nope.test" },
      { type: "domain", pattern: "app.labeler.test" },
    ]);
    expect(findWinningConfiguration([multi], ctx("http://app.labeler.test/"))).toBe(multi);
  });

  it("never matches a modern configuration with zero triggers and no rules", () => {
    const none = conf("none", [], { actions: [{ type: "tab", text: "X" }] });
    const missing = { id: "missing", name: "missing", enabled: true, actions: [{ type: "banner" }] } as unknown as Configuration;
    const real = conf("real", [{ type: "domain", pattern: "app.labeler.test" }]);
    expect(findWinningConfiguration([none, missing], ctx("http://app.labeler.test/"))).toBeNull();
    expect(findWinningConfiguration([none, missing, real], ctx("http://app.labeler.test/"))).toBe(real);
  });

  it("still matches legacy rules-based labels", () => {
    const legacy: Label = {
      id: "legacy",
      name: "Legacy",
      isActive: true,
      rules: [{ dataSource: "hostname", accessor: "", operator: "contains", value: "labeler" }],
      uiLabels: { banners: [] },
    } as unknown as Label;
    expect(findWinningConfiguration([legacy], ctx("http://app.labeler.test/"))).toBe(legacy);
  });

  it("is the same winner that getActiveBanners and getActiveTabActions use", () => {
    const first = conf("first", [{ type: "domain", pattern: "app.labeler.test" }], {
      actions: [{ type: "banner", position: "top", text: "FIRST" }],
    });
    const second = conf("second", [{ type: "domain", pattern: "app.labeler.test" }], {
      actions: [{ type: "tab", text: "SECOND", groupTab: true }],
    });
    const c = ctx("http://app.labeler.test/");
    expect(findWinningConfiguration([first, second], c)).toBe(first);
    expect(getActiveBanners([first, second], c).map((b) => b.text)).toEqual(["FIRST"]);
    expect(getActiveTabActions([first, second], c)).toEqual([]);
  });
});

describe("urlContextFromUrl", () => {
  it("builds a page context from URL data with empty storage and cookies", () => {
    expect(urlContextFromUrl("http://app.labeler.test:4400/a/b?env=prod#h")).toEqual({
      href: "http://app.labeler.test:4400/a/b?env=prod#h",
      hostname: "app.labeler.test",
      port: "4400",
      pathname: "/a/b",
      search: "?env=prod",
      cookies: {},
      localStorage: {},
      sessionStorage: {},
    });
  });

  it("returns null for a URL that cannot be parsed", () => {
    expect(urlContextFromUrl("not a url")).toBeNull();
  });
});
