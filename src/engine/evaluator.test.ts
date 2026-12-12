import { describe, it, expect } from "bun:test";
import {
  getActiveBanners,
  getActiveTabAction,
  recordPageData,
  type PageEvaluationContext,
} from "./evaluator";
import type { Configuration } from "../schema/configuration";

const mockContext: PageEvaluationContext = {
  hostname: "app.prod.example.com",
  pathname: "/dashboard/settings",
  search: "?account=admin&region=us-east-1",
  href: "https://app.prod.example.com/dashboard/settings?account=admin&region=us-east-1",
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

describe("Pipeline Evaluation Engine", () => {
  it("resolves pipeline page-border action with pulse, style, and flash", () => {
    const configWithOutline: Configuration = {
      id: "outline-label",
      name: "Critical Prod",
      enabled: true,
      triggers: [{ type: "host", pattern: "app.prod.example.com" }],
      extractions: [],
      transformations: [],
      actions: [
        {
          type: "page-border",
          color: "rgb(255, 0, 0)",
          width: 5,
          style: "dashed",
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
    expect(active[0].banner.borderStyle).toBe("dashed");
    expect(active[0].banner.pulse).toBe(true);
    expect(active[0].banner.pulseDuration).toBe(3);
    expect(active[0].banner.flash).toBe(true);
  });

  it("resolves configuration with top and bottom banner actions including textSize", () => {
    const configTop: Configuration = {
      id: "conf-top-banner",
      name: "Top Banner Config",
      enabled: true,
      triggers: [{ type: "host", pattern: "app.prod.example.com" }],
      extractions: [],
      transformations: [],
      actions: [
        {
          type: "banner",
          position: "top",
          text: "CRITICAL: PROD ACCESS",
          height: 44,
          textSize: 18,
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
    expect(bannersTop[0].banner.textSize).toBe("18px");
    expect(bannersTop[0].banner.height).toBe("44px");

    const configBottom: Configuration = {
      id: "conf-bottom-banner",
      name: "Bottom Banner Config",
      enabled: true,
      triggers: [{ type: "host", pattern: "app.prod.example.com" }],
      extractions: [],
      transformations: [],
      actions: [
        {
          type: "banner",
          position: "bottom",
          text: "READ ONLY ARCHIVE",
          height: 32,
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
    expect(bannersBottom[0].banner.textSize).toBe("14px");
    expect(bannersBottom[0].banner.height).toBe("32px");
  });

  it("resolves configuration with browser-tab action (declared variables, color, default prefix mode)", () => {
    const configTab: Configuration = {
      id: "conf-tab-action",
      name: "Tab Guard Config",
      enabled: true,
      triggers: [{ type: "host", pattern: "app.prod.example.com" }],
      extractions: [
        { type: "url", part: "hostname", targetVariable: "HOST" },
        { type: "local-storage", key: "tenant", targetVariable: "TENANT" },
      ],
      transformations: [],
      actions: [
        {
          type: "browser-tab",
          text: "[PROD - {{$HOST}} / {{$TENANT}}]",
          color: "#06b6d4",
        },
      ],
    };

    const tabAction = getActiveTabAction([configTab], mockContext);
    expect(tabAction).not.toBeNull();
    expect(tabAction?.text).toBe("[PROD - app.prod.example.com / tenant-acme]");
    expect(tabAction?.color).toBe("#06b6d4");
    expect(tabAction?.mode).toBe("prefix");
    expect(tabAction?.labelName).toBe("Tab Guard Config");
    expect(tabAction?.groupTab).toBe(false);

    const configTabWithGroup: Configuration = {
      ...configTab,
      actions: [{ ...configTab.actions![0], groupTab: true } as Configuration["actions"] extends (infer A)[] | undefined ? A : never],
    };
    expect(getActiveTabAction([configTabWithGroup], mockContext)?.groupTab).toBe(true);

    const configTabReplace: Configuration = {
      id: "conf-tab-replace",
      name: "Replace Tab Config",
      enabled: true,
      triggers: [{ type: "host", pattern: "app.prod.example.com" }],
      extractions: [],
      transformations: [],
      actions: [
        {
          type: "browser-tab",
          text: "CRITICAL PROD",
          mode: "replace",
          color: "#dc2626",
        },
      ],
    };

    const tabActionReplace = getActiveTabAction([configTabReplace], mockContext);
    expect(tabActionReplace).not.toBeNull();
    expect(tabActionReplace?.text).toBe("CRITICAL PROD");
    expect(tabActionReplace?.color).toBe("#dc2626");
    expect(tabActionReplace?.mode).toBe("replace");

    const disabledConfig: Configuration = { ...configTabReplace, enabled: false };
    expect(getActiveTabAction([disabledConfig], mockContext)).toBeNull();
  });
});
