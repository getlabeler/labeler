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
  cookies: {},
  localStorage: {},
  sessionStorage: {},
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
    // 0 actions permitted
    const zeroActionConfig = {
      id: "config-zero",
      name: "Zero Actions Draft",
      isActive: true,
      triggers: [{ type: "domain", pattern: "staging.app.net", matchType: "exact" }],
      extractions: [],
      transformations: [],
      actions: [],
    };
    expect(() => configurationSchema.parse(zeroActionConfig)).not.toThrow();

    // Multiple actions
    const multiActionConfig = {
      id: "config-multi",
      name: "Production Database Admin",
      isActive: true,
      triggers: [{ type: "domain", pattern: "staging.app.net", matchType: "exact" }],
      extractions: [],
      transformations: [],
      actions: [
        {
          type: "page_border",
          color: "#D32F2F",
          width: "4px",
          style: "solid",
          pulse: true,
          pulseDuration: 3,
        },
        {
          type: "banner",
          position: "top",
          color: "#D32F2F",
          textColor: "#FFFFFF",
          content: "CRITICAL: PRODUCTION DATABASE ACCESS",
        },
        {
          type: "tab_title",
          mode: "prefix",
          text: "[PROD] ",
        },
        {
          type: "corner_badge",
          corner: "top-right",
          text: "LIVE DB",
          color: "#B71C1C",
        },
      ],
    };
    const parsed = configurationSchema.parse(multiActionConfig);
    expect(parsed.actions.length).toBe(4);
  });

  it("evaluates active configuration with 0 actions without error", () => {
    const config: Configuration = {
      id: "config-empty",
      name: "Draft Config",
      isActive: true,
      triggers: [{ type: "domain", pattern: "staging.app.net", matchType: "exact" }],
      extractions: [],
      transformations: [],
      actions: [],
    };

    expect(evaluateConfiguration(config, mockContext)).toBe(true);
    const banners = getActiveBanners([config], mockContext);
    expect(banners).toEqual([]);
    const tabs = getActiveTabActions([config], mockContext);
    expect(tabs).toEqual([]);
    expect(getActiveTabAction([config], mockContext)).toBeNull();
  });

  it("resolves multiple DOM indicator actions concurrently in configured order", () => {
    const config: Configuration = {
      id: "config-multi-dom",
      name: "Staging Guard",
      isActive: true,
      triggers: [{ type: "domain", pattern: "staging.app.net", matchType: "exact" }],
      extractions: [],
      transformations: [],
      actions: [
        {
          type: "page_border",
          color: "#D32F2F",
          width: "4px",
          pulse: true,
          pulseDuration: 3,
        },
        {
          type: "banner",
          position: "top",
          color: "#D32F2F",
          textColor: "#FFFFFF",
          content: "PRODUCTION LIVE",
        },
        {
          type: "corner_badge",
          position: "top-right",
          text: "LIVE DB",
          color: "#B71C1C",
        },
      ],
    };

    const banners = getActiveBanners([config], mockContext);
    expect(banners.length).toBe(3);
    // Index 0: page_border
    expect(banners[0].banner.type).toBe("page_border");
    expect(banners[0].banner.color).toBe("#D32F2F");
    expect(banners[0].banner.bannerSize).toBe("4px");
    // Index 1: top_banner
    expect(banners[1].banner.type).toBe("top_banner");
    expect(banners[1].text).toBe("PRODUCTION LIVE");
    // Index 2: corner_banner
    expect(banners[2].banner.type).toBe("corner_banner");
    expect(banners[2].text).toBe("LIVE DB");
  });

  it("resolves tab title actions in configured sequential order", () => {
    const config: Configuration = {
      id: "config-tabs",
      name: "Tab Mutations",
      isActive: true,
      triggers: [{ type: "domain", pattern: "staging.app.net", matchType: "exact" }],
      extractions: [],
      transformations: [],
      actions: [
        {
          type: "tab_title",
          mode: "prefix",
          text: "[PROD]",
        },
        {
          type: "tab_title",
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

    // Test sequential title computation
    const originalTitle = "Dashboard";
    const resultTitle = computeSequentialTitle(originalTitle, tabActions);
    expect(resultTitle).toBe("[PROD] Dashboard - CLUSTER");
  });

  it("reordering actions shifts execution and serialization order", () => {
    const originalActions = [
      { type: "page_border" as const, color: "#FF0000" },
      { type: "banner" as const, position: "top" as const, content: "BANNER" },
      { type: "tab_title" as const, mode: "prefix" as const, text: "[PROD] " },
    ];

    // Swap index 0 and 1
    const reorderedActions = [
      originalActions[1],
      originalActions[0],
      originalActions[2],
    ];

    const config: Configuration = {
      id: "config-reordered",
      name: "Reordered Config",
      isActive: true,
      triggers: [{ type: "domain", pattern: "staging.app.net", matchType: "exact" }],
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
