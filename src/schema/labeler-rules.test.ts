import { describe, it, expect } from "bun:test";
import {
  labelSchema,
  labelerRulesSchema,
  ruleSchema,
  bannerSchema,
  type Label,
} from "./labeler-rules";

describe("Labeler Rules Schema", () => {
  it("validates a minimal valid rule", () => {
    const rawRule = {
      dataSource: "hostname",
      accessor: "",
      operator: "=",
      value: "localhost",
    };
    const parsed = ruleSchema.parse(rawRule);
    expect(parsed.dataSource).toBe("hostname");
    expect(parsed.value).toBe("localhost");
  });

  it("validates a static top banner", () => {
    const rawBanner = {
      type: "top_banner",
      color: "#d32f2f",
      opacity: 0.9,
      content: {
        type: "static",
        text: "PRODUCTION",
      },
      bannerSize: "medium",
      textSize: "14px",
      textFont: "sans-serif",
    };
    const parsed = bannerSchema.parse(rawBanner);
    expect(parsed.type).toBe("top_banner");
    expect(parsed.content.type).toBe("static");
  });

  it("validates safe template banner content", () => {
    const rawBanner = {
      type: "corner_banner",
      color: "#2e7d32",
      opacity: 1,
      content: {
        type: "template",
        template: "Tenant: {{localStorage.tenant}}",
      },
      bannerSize: "small",
      textSize: "12px",
      textFont: "sans-serif",
    };
    const parsed = bannerSchema.parse(rawBanner);
    expect(parsed.content.type).toBe("template");
  });

  it("validates a complete label entity", () => {
    const sampleLabel: Label = {
      id: "label-1",
      name: "Local Dev Indicator",
      isActive: true,
      rules: [
        {
          dataSource: "hostname",
          accessor: "",
          operator: "contains",
          value: "localhost",
        },
      ],
      uiLabels: {
        banners: [
          {
            type: "top_banner",
            color: "#1976d2",
            opacity: 0.95,
            content: {
              type: "static",
              text: "LOCAL ENVIRONMENT",
            },
            bannerSize: "medium",
            textSize: "13px",
            textFont: "sans-serif",
          },
        ],
      },
    };

    const parsed = labelSchema.parse(sampleLabel);
    expect(parsed.id).toBe("label-1");
    expect(parsed.rules.length).toBe(1);
    expect(parsed.uiLabels.banners.length).toBe(1);
  });

  it("rejects invalid banner opacity out of bounds", () => {
    const invalidBanner = {
      type: "top_banner",
      color: "#ff0000",
      opacity: 1.5, // exceeds 1
      content: {
        type: "static",
        text: "INVALID",
      },
      bannerSize: "medium",
      textSize: "14px",
      textFont: "sans-serif",
    };
    expect(() => bannerSchema.parse(invalidBanner)).toThrow();
  });

  it("validates full labeler rules config root", () => {
    const config = {
      labels: [],
    };
    const parsed = labelerRulesSchema.parse(config);
    expect(parsed.labels).toEqual([]);
  });

  it("validates outline page_border with pulse and flash properties", () => {
    const rawBanner = {
      type: "page_border",
      color: "#ff0000",
      opacity: 0.9,
      content: {
        type: "static",
        text: "",
      },
      bannerSize: "6px",
      textSize: "14px",
      textFont: "sans-serif",
      pulse: true,
      pulseDuration: 4.5,
      flash: true,
    };
    const parsed = bannerSchema.parse(rawBanner);
    expect(parsed.type).toBe("page_border");
    expect(parsed.pulse).toBe(true);
    expect(parsed.pulseDuration).toBe(4.5);
    expect(parsed.flash).toBe(true);
  });
});
