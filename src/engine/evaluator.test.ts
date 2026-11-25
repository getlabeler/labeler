import { describe, it, expect } from "bun:test";
import {
  evaluateRule,
  evaluateLabel,
  resolveBannerText,
  getActiveBanners,
  getActiveTabAction,
  recordPageData,
  type PageEvaluationContext,
} from "./evaluator";
import type { Label, Rule } from "../schema/labeler-rules";
import type { Configuration } from "../schema/configuration";

const mockContext: PageEvaluationContext = {
  hostname: "app.prod.example.com",
  pathname: "/dashboard/settings",
  search: "?account=admin&region=us-east-1",
  data: recordPageData({
  cookies: {
    session_env: "production",
    user_id: "user-42",
  },
  localStorage: {
    tenant: "tenant-acme",
    version: "2",
  },
  sessionStorage: {
    authToken: "token-abc",
  },
  }),
};

describe("Rule Evaluation Engine", () => {
  it("matches hostname with exact equality", () => {
    const rule: Rule = {
      dataSource: "hostname",
      accessor: "",
      operator: "=",
      value: "app.prod.example.com",
    };
    expect(evaluateRule(rule, mockContext)).toBe(true);
  });

  it("matches path with contains operator", () => {
    const rule: Rule = {
      dataSource: "path",
      accessor: "",
      operator: "contains",
      value: "dashboard",
    };
    expect(evaluateRule(rule, mockContext)).toBe(true);
  });

  it("matches query parameter value", () => {
    const rule: Rule = {
      dataSource: "query",
      accessor: "account",
      operator: "=",
      value: "admin",
    };
    expect(evaluateRule(rule, mockContext)).toBe(true);
  });

  it("matches cookie value", () => {
    const rule: Rule = {
      dataSource: "cookie",
      accessor: "session_env",
      operator: "=",
      value: "production",
    };
    expect(evaluateRule(rule, mockContext)).toBe(true);
  });

  it("matches numeric comparison on localStorage", () => {
    const rule: Rule = {
      dataSource: "localStorage",
      accessor: "version",
      operator: ">=",
      value: "2",
    };
    expect(evaluateRule(rule, mockContext)).toBe(true);
  });

  it("fails rule when value does not match", () => {
    const rule: Rule = {
      dataSource: "hostname",
      accessor: "",
      operator: "=",
      value: "staging.example.com",
    };
    expect(evaluateRule(rule, mockContext)).toBe(false);
  });

  it("evaluates combinators (AND / OR) within a label", () => {
    const labelWithAnd: Label = {
      id: "label-prod",
      name: "Prod Admin",
      isActive: true,
      rules: [
        {
          dataSource: "hostname",
          accessor: "",
          operator: "contains",
          value: "prod",
          combinator: "and",
        },
        {
          dataSource: "cookie",
          accessor: "session_env",
          operator: "=",
          value: "production",
        },
      ],
      uiLabels: { banners: [] },
    };
    expect(evaluateLabel(labelWithAnd, mockContext)).toBe(true);

    const labelWithFailingAnd: Label = {
      ...labelWithAnd,
      rules: [
        labelWithAnd.rules[0],
        {
          dataSource: "cookie",
          accessor: "session_env",
          operator: "=",
          value: "staging",
        },
      ],
    };
    expect(evaluateLabel(labelWithFailingAnd, mockContext)).toBe(false);
  });

  it("interpolates template banner text without eval", () => {
    const templateContent = {
      type: "template" as const,
      template: "Cluster: {{hostname}} | Tenant: {{localStorage.tenant}}",
    };
    const resolved = resolveBannerText(templateContent, mockContext);
    expect(resolved).toBe("Cluster: app.prod.example.com | Tenant: tenant-acme");
  });

  it("returns active banners for matching labels", () => {
    const label: Label = {
      id: "prod-banner",
      name: "Prod Alert",
      isActive: true,
      rules: [
        {
          dataSource: "hostname",
          accessor: "",
          operator: "contains",
          value: "prod",
        },
      ],
      uiLabels: {
        banners: [
          {
            type: "top_banner",
            color: "#d32f2f",
            opacity: 1,
            content: { type: "static", text: "PRODUCTION ENVIRONMENT" },
            bannerSize: "medium",
            textSize: "14px",
            textFont: "sans-serif",
          },
        ],
      },
    };

    const active = getActiveBanners([label], mockContext);
    expect(active.length).toBe(1);
    expect(active[0].text).toBe("PRODUCTION ENVIRONMENT");
    expect(active[0].banner.color).toBe("#d32f2f");
  });

  it("resolves pipeline page_border action with pulse and flash defaults and custom durations", () => {
    const configWithOutline = {
      id: "outline-label",
      name: "Critical Prod",
      isActive: true,
      triggers: [
        {
          type: "domain" as const,
          pattern: "app.prod.example.com",
          matchType: "exact" as const,
        },
      ],
      extractions: [],
      transformations: [],
      actions: [
        {
          type: "page_border" as const,
          color: "rgb(255, 0, 0)",
          width: "5px",
          opacity: 0.8,
          pulse: true,
          pulseDuration: 3,
          flash: true,
        },
      ],
    };

    const active = getActiveBanners([configWithOutline], mockContext);
    expect(active.length).toBe(1);
    expect(active[0].banner.type).toBe("page_border");
    expect(active[0].banner.bannerSize).toBe("5px");
    expect(active[0].banner.pulse).toBe(true);
    expect(active[0].banner.pulseDuration).toBe(3);
    expect(active[0].banner.flash).toBe(true);
  });

  it("resolves modern configuration with top and bottom banner actions", () => {
    const configTop: Configuration = {
      id: "conf-top-banner",
      name: "Top Banner Config",
      isActive: true,
      triggers: [{ type: "domain" as const, pattern: "app.prod.example.com", matchType: "exact" as const }],
      extractions: [],
      transformations: [],
      actions: [
        {
          type: "banner" as const,
          position: "top" as const,
          text: "CRITICAL: PROD ACCESS",
          height: "44px",
          color: "rgb(239, 68, 68)",
          opacity: 0.95,
          textColor: "rgb(255, 255, 255)",
          textFont: "monospace",
        },
      ],
    };

    const bannersTop = getActiveBanners([configTop], mockContext);
    expect(bannersTop.length).toBe(1);
    expect(bannersTop[0].banner.type).toBe("top_banner");
    expect(bannersTop[0].text).toBe("CRITICAL: PROD ACCESS");
    expect(bannersTop[0].banner.color).toBe("rgb(239, 68, 68)");
    expect(bannersTop[0].banner.opacity).toBe(0.95);
    expect(bannersTop[0].banner.textColor).toBe("rgb(255, 255, 255)");
    expect(bannersTop[0].banner.textFont).toBe("monospace");
    expect(bannersTop[0].banner.height).toBe("44px");

    const configBottom: Configuration = {
      id: "conf-bottom-banner",
      name: "Bottom Banner Config",
      isActive: true,
      triggers: [{ type: "domain" as const, pattern: "app.prod.example.com", matchType: "exact" as const }],
      extractions: [],
      transformations: [],
      actions: [
        {
          type: "banner" as const,
          position: "bottom" as const,
          text: "READ ONLY ARCHIVE",
          height: "32px",
          color: "#2563eb",
          opacity: 0.8,
          textColor: "#fef08a",
          textFont: "serif",
        },
      ],
    };

    const bannersBottom = getActiveBanners([configBottom], mockContext);
    expect(bannersBottom.length).toBe(1);
    expect(bannersBottom[0].banner.type).toBe("bottom_banner");
    expect(bannersBottom[0].text).toBe("READ ONLY ARCHIVE");
    expect(bannersBottom[0].banner.color).toBe("#2563eb");
    expect(bannersBottom[0].banner.opacity).toBe(0.8);
    expect(bannersBottom[0].banner.textColor).toBe("#fef08a");
    expect(bannersBottom[0].banner.textFont).toBe("serif");
    expect(bannersBottom[0].banner.height).toBe("32px");
  });

  it("resolves modern configuration with tab action (text, color, mode)", () => {
    const configTab: Configuration = {
      id: "conf-tab-action",
      name: "Tab Guard Config",
      isActive: true,
      triggers: [{ type: "domain" as const, pattern: "app.prod.example.com", matchType: "exact" as const }],
      extractions: [],
      transformations: [],
      actions: [
        {
          type: "tab" as const,
          text: "[PROD - {{hostname}}]",
          mode: "prefix" as const,
          color: "#06b6d4",
        },
      ],
    };

    const tabAction = getActiveTabAction([configTab], mockContext);
    expect(tabAction).not.toBeNull();
    expect(tabAction?.text).toBe("[PROD - app.prod.example.com]");
    expect(tabAction?.color).toBe("#06b6d4");
    expect(tabAction?.mode).toBe("prefix");
    expect(tabAction?.labelName).toBe("Tab Guard Config");
    expect(tabAction?.groupTab).toBe(false);

    const configTabWithGroup: Configuration = {
      ...configTab,
      actions: [{ ...configTab.actions![0], groupTab: true }],
    };
    expect(getActiveTabAction([configTabWithGroup], mockContext)?.groupTab).toBe(true);

    const configTabReplace: Configuration = {
      id: "conf-tab-replace",
      name: "Replace Tab Config",
      isActive: true,
      triggers: [{ type: "domain" as const, pattern: "app.prod.example.com", matchType: "exact" as const }],
      extractions: [],
      transformations: [],
      actions: [
        {
          type: "tab" as const,
          text: "CRITICAL PROD",
          mode: "replace" as const,
          color: "#dc2626",
        },
      ],
    };

    const tabActionReplace = getActiveTabAction([configTabReplace], mockContext);
    expect(tabActionReplace).not.toBeNull();
    expect(tabActionReplace?.text).toBe("CRITICAL PROD");
    expect(tabActionReplace?.color).toBe("#dc2626");
    expect(tabActionReplace?.mode).toBe("replace");

    // When inactive, returns null
    const inactiveConfig = { ...configTabReplace, isActive: false };
    expect(getActiveTabAction([inactiveConfig], mockContext)).toBeNull();
  });
});
