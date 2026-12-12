import { describe, it, expect } from "bun:test";
import {
  findWinningConfiguration,
  urlContextFromUrl,
  getActiveBanners,
  getActiveTabActions,
} from "./pipeline-evaluator";
import * as engineIndex from "../index";
import * as engineFacade from "../evaluator";
import type { Configuration, Trigger } from "../../schema/configuration";

const ctx = (url: string) => {
  const c = urlContextFromUrl(url);
  if (!c) throw new Error(`bad url ${url}`);
  return c;
};

const conf = (id: string, triggers: Trigger[], extra: Partial<Configuration> = {}): Configuration =>
  ({ id, name: id, enabled: true, triggers, actions: [], ...extra }) as Configuration;

describe("findWinningConfiguration", () => {
  it("is exported from the engine index and the evaluator facade", () => {
    expect(engineIndex.findWinningConfiguration).toBe(findWinningConfiguration);
    expect(engineFacade.findWinningConfiguration).toBe(findWinningConfiguration);
  });

  it("returns the first matching configuration, not a later one", () => {
    const a = conf("a", [{ type: "host", pattern: "app.labeler.test" }]);
    const b = conf("b", [{ type: "host", pattern: "app.labeler.test" }]);
    expect(findWinningConfiguration([a, b], ctx("http://app.labeler.test/"))).toBe(a);
  });

  it("returns null when no configuration matches", () => {
    const a = conf("a", [{ type: "host", pattern: "other.test" }]);
    expect(findWinningConfiguration([a], ctx("http://app.labeler.test/"))).toBeNull();
  });

  it("skips configurations with enabled: false", () => {
    const off = conf("off", [{ type: "host", pattern: "app.labeler.test" }], { enabled: false });
    const on = conf("on", [{ type: "host", pattern: "app.labeler.test" }]);
    expect(findWinningConfiguration([off, on], ctx("http://app.labeler.test/"))).toBe(on);
  });

  it("evaluates regex triggers against target path", () => {
    const re = conf("re", [{ type: "regex", target: "path", pattern: "^/admin" }]);
    expect(findWinningConfiguration([re], ctx("https://console.example.com/admin/x"))).toBe(re);
    expect(findWinningConfiguration([re], ctx("https://console.example.com/home"))).toBeNull();
  });

  it("evaluates wildcard host triggers", () => {
    const wc = conf("wc", [{ type: "host", pattern: "*.example.com" }]);
    expect(findWinningConfiguration([wc], ctx("https://a.example.com/"))).toBe(wc);
    expect(findWinningConfiguration([wc], ctx("https://example.org/"))).toBeNull();
  });

  it("ORs the triggers of one configuration", () => {
    const multi = conf("multi", [
      { type: "host", pattern: "nope.test" },
      { type: "host", pattern: "app.labeler.test" },
    ]);
    expect(findWinningConfiguration([multi], ctx("http://app.labeler.test/"))).toBe(multi);
  });

  it("never matches a configuration with zero triggers", () => {
    const none = conf("none", [] as unknown as Trigger[], { actions: [{ type: "browser-tab", text: "X" }] });
    const missing = { id: "missing", name: "missing", enabled: true, actions: [{ type: "banner", text: "X" }] } as unknown as Configuration;
    const real = conf("real", [{ type: "host", pattern: "app.labeler.test" }]);
    expect(findWinningConfiguration([none, missing], ctx("http://app.labeler.test/"))).toBeNull();
    expect(findWinningConfiguration([none, missing, real], ctx("http://app.labeler.test/"))).toBe(real);
  });

  it("is the same winner that getActiveBanners and getActiveTabActions use", () => {
    const first = conf("first", [{ type: "host", pattern: "app.labeler.test" }], {
      actions: [{ type: "banner", position: "top", text: "FIRST" }],
    });
    const second = conf("second", [{ type: "host", pattern: "app.labeler.test" }], {
      actions: [{ type: "browser-tab", text: "SECOND", groupTab: true }],
    });
    const c = ctx("http://app.labeler.test/");
    expect(findWinningConfiguration([first, second], c)).toBe(first);
    expect(getActiveBanners([first, second], c).map((b) => b.text)).toEqual(["FIRST"]);
    expect(getActiveTabActions([first, second], c)).toEqual([]);
  });
});

describe("urlContextFromUrl", () => {
  it("builds a page context from URL data with no cookie or storage reader", () => {
    expect(urlContextFromUrl("http://app.labeler.test:4400/a/b?env=prod#h")).toEqual({
      href: "http://app.labeler.test:4400/a/b?env=prod#h",
      hostname: "app.labeler.test",
      port: "4400",
      pathname: "/a/b",
      search: "?env=prod",
    });
  });

  it("returns null for a URL that cannot be parsed", () => {
    expect(urlContextFromUrl("not a url")).toBeNull();
  });
});
