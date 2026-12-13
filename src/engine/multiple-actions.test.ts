import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import {
  getActiveBanners,
  getActiveTabActions,
  getActiveTabAction,
  evaluateConfiguration,
  type PageEvaluationContext,
} from "./evaluator";
import { getTabIndicatorManager, computeSequentialTitle } from "../content/tab-title";
import { configurationSchema } from "../schema/configuration";
import type { Configuration } from "../schema/configuration";

const mockContext: PageEvaluationContext = {
  hostname: "staging.app.net",
  pathname: "/dashboard",
  search: "",
  href: "https://staging.app.net/dashboard",
};

describe("Multiple Actions Configuration & Ordering Engine", () => {
  beforeEach(() => {
    if (typeof document !== "undefined") {
      document.title = "Dashboard";
    }
  });

  afterEach(() => {
    if (typeof document !== "undefined") {
      getTabIndicatorManager().clear();
    }
  });

  it("validates configuration schema with 0, 1, or multiple actions", () => {
    const zeroActionConfig = {
      id: "config-zero",
      name: "Zero Actions Draft",
      enabled: true,
      triggers: [{ type: "host", pattern: "staging.app.net" }],
      extractions: [],
      transformations: [],
      actions: [],
    };
    expect(() => configurationSchema.parse(zeroActionConfig)).not.toThrow();

    const multiActionConfig = {
      id: "config-multi",
      name: "Production Database Admin",
      enabled: true,
      triggers: [{ type: "host", pattern: "staging.app.net" }],
      extractions: [],
      transformations: [],
      actions: [
        {
          type: "page-border",
          color: "#D32F2F",
          width: 4,
          style: "solid",
          pulse: true,
          pulseDuration: 3,
        },
        {
          type: "banner",
          position: "top",
          color: "#D32F2F",
          textColor: "#FFFFFF",
          text: "CRITICAL: PRODUCTION DATABASE ACCESS",
        },
        {
          type: "browser-tab",
          mode: "prefix",
          text: "[PROD] ",
        },
        {
          type: "corner-badge",
          corner: "top-right",
          text: "LIVE DB",
          color: "#B71C1C",
        },
      ],
    };
    const parsed = configurationSchema.parse(multiActionConfig);
    expect(parsed.actions?.length).toBe(4);
  });

  it("evaluates active configuration with 0 actions without error", () => {
    const config: Configuration = {
      id: "config-empty",
      name: "Draft Config",
      enabled: true,
      triggers: [{ type: "host", pattern: "staging.app.net" }],
      extractions: [],
      transformations: [],
      actions: [],
    };

    expect(evaluateConfiguration(config, mockContext)).toBe(true);
    expect(getActiveBanners([config], mockContext)).toEqual([]);
    expect(getActiveTabActions([config], mockContext)).toEqual([]);
    expect(getActiveTabAction([config], mockContext)).toBeNull();
  });

  it("resolves multiple DOM indicator actions concurrently in configured order", () => {
    const config: Configuration = {
      id: "config-multi-dom",
      name: "Staging Guard",
      enabled: true,
      triggers: [{ type: "host", pattern: "staging.app.net" }],
      extractions: [],
      transformations: [],
      actions: [
        {
          type: "page-border",
          color: "#D32F2F",
          width: 4,
          style: "dashed",
          pulse: true,
          pulseDuration: 3,
        },
        {
          type: "banner",
          position: "top",
          color: "#D32F2F",
          textColor: "#FFFFFF",
          text: "PRODUCTION LIVE",
          textSize: 16,
        },
        {
          type: "corner-badge",
          corner: "top-right",
          text: "LIVE DB",
          color: "#B71C1C",
        },
      ],
    };

    const banners = getActiveBanners([config], mockContext);
    expect(banners.length).toBe(3);
    expect(banners[0].banner.type).toBe("page_border");
    expect(banners[0].banner.color).toBe("#D32F2F");
    expect(banners[0].banner.bannerSize).toBe("4px");
    expect(banners[0].banner.borderStyle).toBe("dashed");

    expect(banners[1].banner.type).toBe("top_banner");
    expect(banners[1].text).toBe("PRODUCTION LIVE");
    expect(banners[1].banner.textSize).toBe("16px");

    expect(banners[2].banner.type).toBe("corner_banner");
    expect(banners[2].text).toBe("LIVE DB");
  });

  it("resolves browser-tab actions in configured sequential order and defaults mode to prefix", () => {
    const config: Configuration = {
      id: "config-tabs",
      name: "Tab Mutations",
      enabled: true,
      triggers: [{ type: "host", pattern: "staging.app.net" }],
      extractions: [],
      transformations: [],
      actions: [
        {
          type: "browser-tab",
          text: "[PROD]",
        },
        {
          type: "browser-tab",
          mode: "suffix",
          text: " - CLUSTER",
        },
      ],
    };

    const tabActions = getActiveTabActions([config], mockContext);
    expect(tabActions.length).toBe(2);
    expect(tabActions[0].mode).toBe("prefix");
    expect(tabActions[0].text).toBe("[PROD]");
    expect(tabActions[1].mode).toBe("suffix");
    expect(tabActions[1].text).toBe(" - CLUSTER");

    const originalTitle = "Dashboard";
    const resultTitle = computeSequentialTitle(originalTitle, tabActions);
    expect(resultTitle).toBe("[PROD] Dashboard - CLUSTER");
  });

  it("reordering actions shifts execution and serialization order", () => {
    const originalActions: Configuration["actions"] = [
      { type: "page-border", color: "#FF0000" },
      { type: "banner", position: "top", text: "BANNER" },
      { type: "browser-tab", mode: "prefix", text: "[PROD] " },
    ];

    const reorderedActions = [originalActions[1], originalActions[0], originalActions[2]];

    const config: Configuration = {
      id: "config-reordered",
      name: "Reordered Config",
      enabled: true,
      triggers: [{ type: "host", pattern: "staging.app.net" }],
      extractions: [],
      transformations: [],
      actions: reorderedActions,
    };

    const banners = getActiveBanners([config], mockContext);
    expect(banners.length).toBe(2);
    expect(banners[0].banner.type).toBe("top_banner");
    expect(banners[1].banner.type).toBe("page_border");

    const tabs = getActiveTabActions([config], mockContext);
    expect(tabs.length).toBe(1);
    expect(tabs[0].text).toBe("[PROD] ");
  });
});
