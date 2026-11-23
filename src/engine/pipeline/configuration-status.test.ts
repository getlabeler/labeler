import { describe, it, expect } from "bun:test";
import { getConfigurationStatuses } from "./configuration-status";
import { findWinningConfiguration, urlContextFromUrl } from "./pipeline-evaluator";
import type { Configuration } from "../../schema/configuration";

const conf = (id: string, triggers: unknown[], extra: Record<string, unknown> = {}) =>
  ({ id, name: id, triggers, actions: [], ...extra }) as unknown as Configuration;

const domain = (pattern: string, matchType?: string) => ({ type: "domain", pattern, matchType });

describe("getConfigurationStatuses", () => {
  it("marks the first matching configuration Applied and the rest No match", () => {
    const configs = [
      conf("a", [domain("other.test")]),
      conf("b", [domain("app.labeler.test")]),
    ];
    expect(getConfigurationStatuses(configs, "http://app.labeler.test/")).toEqual([
      { id: "a", position: 1, status: "no-match" },
      { id: "b", position: 2, status: "applied" },
    ]);
  });
});

describe("getConfigurationStatuses: shadowing and enabled state", () => {
  it("marks later matches Shadowed with the applied configuration's id, position and name", () => {
    const configs = [
      conf("x", [domain("other.test")]),
      conf("a", [domain("app.labeler.test")]),
      conf("b", [domain("labeler.test", "subdomain")]),
      conf("c", [{ type: "regex", pattern: "labeler\\.test" }]),
    ];
    expect(getConfigurationStatuses(configs, "https://app.labeler.test/x")).toEqual([
      { id: "x", position: 1, status: "no-match" },
      { id: "a", position: 2, status: "applied" },
      { id: "b", position: 3, status: "shadowed", shadowedBy: { id: "a", position: 2, name: "a" } },
      { id: "c", position: 4, status: "shadowed", shadowedBy: { id: "a", position: 2, name: "a" } },
    ]);
  });

  it("marks isActive: false Disabled even when its triggers match, and the next match is Applied", () => {
    const configs = [
      conf("off", [domain("app.labeler.test")], { isActive: false }),
      conf("on", [domain("app.labeler.test")]),
    ];
    expect(getConfigurationStatuses(configs, "http://app.labeler.test/")).toEqual([
      { id: "off", position: 1, status: "disabled" },
      { id: "on", position: 2, status: "applied" },
    ]);
  });

  it("treats an absent isActive as enabled", () => {
    const c = conf("a", [domain("app.labeler.test")]);
    delete (c as Partial<Configuration>).isActive;
    expect(getConfigurationStatuses([c], "http://app.labeler.test/")[0].status).toBe("applied");
  });

  it("ignores actions and predicates: zero actions or gated-off actions still apply or shadow", () => {
    const gated = conf("gated", [domain("app.labeler.test")], {
      actions: [
        {
          type: "banner",
          text: "x",
          predicate: "$ROLE == 'never'",
        },
      ],
    });
    const empty = conf("empty", [domain("app.labeler.test")]);
    expect(getConfigurationStatuses([gated, empty], "http://app.labeler.test/").map((s) => s.status)).toEqual([
      "applied",
      "shadowed",
    ]);
  });

  it("marks a configuration with no triggers No match", () => {
    expect(getConfigurationStatuses([conf("a", [])], "http://app.labeler.test/")).toEqual([
      { id: "a", position: 1, status: "no-match" },
    ]);
  });

  it("matches with any trigger (OR)", () => {
    const c = conf("a", [domain("other.test"), domain("app.labeler.test")]);
    expect(getConfigurationStatuses([c], "http://app.labeler.test/")[0].status).toBe("applied");
  });
});

describe("getConfigurationStatuses: non-web URLs", () => {
  const configs = [
    conf("catch-all", [{ type: "regex", pattern: ".*" }]),
    conf("newtab", [domain("newtab")]),
    conf("extensions", [domain("extensions")]),
    conf("off", [domain("newtab")], { isActive: false }),
  ];
  for (const url of [
    "chrome://newtab/",
    "chrome://extensions/",
    "chrome-extension://abc/index.html",
    "about:blank",
    "edge://settings",
    "view-source:https://app.labeler.test/",
    "",
    "not a url",
    undefined,
    null,
  ]) {
    it(`gives no Applied configuration for ${JSON.stringify(url)}`, () => {
      const statuses = getConfigurationStatuses(configs, url);
      expect(statuses.map((s) => s.status)).toEqual(["no-match", "no-match", "no-match", "disabled"]);
    });
  }
});

describe("getConfigurationStatuses: trigger kinds, IP-only hosts and ports", () => {
  const configs = [
    conf("ip-port", [domain("127.0.0.1:4100")]),
    conf("ip", [domain("127.0.0.1")]),
    conf("localhost-3000", [domain("localhost:3000")]),
    conf("wildcard", [domain("*.labeler.test")]),
    conf("regex-admin", [{ type: "regex", pattern: "/admin" }]),
    conf("exact", [domain("labeler.test")]),
    conf("ipv6", [domain("[::1]:8080")]),
    conf("off-ip", [domain("10.0.0.5")], { isActive: false }),
  ];
  const cases: Array<[string, string | null, string[]]> = [
    ["http://127.0.0.1:4100/", "ip-port", ["ip"]],
    ["http://127.0.0.1:4101/", "ip", []],
    ["http://127.0.0.1/", "ip", []],
    ["http://localhost:3000/a", "localhost-3000", []],
    ["http://localhost:3001/a", null, []],
    ["http://app.labeler.test:4100/", "wildcard", []],
    ["https://app.labeler.test/admin", "wildcard", ["regex-admin"]],
    ["https://labeler.test/admin", "regex-admin", ["exact"]],
    ["https://labeler.test/", "exact", []],
    ["http://[::1]:8080/", "ipv6", []],
    ["http://10.0.0.5/", null, []],
  ];
  for (const [url, appliedId, shadowedIds] of cases) {
    it(`${url} applies ${appliedId ?? "nothing"}`, () => {
      const statuses = getConfigurationStatuses(configs, url);
      expect(statuses.find((s) => s.status === "applied")?.id ?? null).toBe(appliedId);
      expect(statuses.filter((s) => s.status === "shadowed").map((s) => s.id)).toEqual(shadowedIds);
      expect(statuses.find((s) => s.id === "off-ip")?.status).toBe("disabled");
    });
  }

  it("agrees with the content script and background worker winner for every URL", () => {
    for (const [url] of cases) {
      const u = new URL(url);
      // The content script builds its context from window.location (getCurrentPageContext).
      const contentCtx = {
        hostname: u.hostname,
        port: u.port,
        pathname: u.pathname,
        search: u.search,
        href: u.href,
        cookies: {},
        localStorage: {},
        sessionStorage: {},
      };
      const contentWinner = findWinningConfiguration(configs, contentCtx)?.id ?? null;
      // The background worker builds its context from the tab URL.
      const backgroundCtx = urlContextFromUrl(url);
      const backgroundWinner = backgroundCtx ? (findWinningConfiguration(configs, backgroundCtx)?.id ?? null) : null;
      const applied = getConfigurationStatuses(configs, url).find((s) => s.status === "applied")?.id ?? null;
      expect({ url, applied }).toEqual({ url, applied: contentWinner });
      expect({ url, applied }).toEqual({ url, applied: backgroundWinner });
    }
  });
});
