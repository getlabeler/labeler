import { describe, it, expect } from "bun:test";
import {
  evaluateRule,
  evaluateLabel,
  resolveBannerText,
  getActiveBanners,
  type PageEvaluationContext,
} from "./evaluator";
import type { Label, Rule } from "../schema/labeler-rules";

const mockContext: PageEvaluationContext = {
  hostname: "app.prod.example.com",
  pathname: "/dashboard/settings",
  search: "?account=admin&region=us-east-1",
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
});
