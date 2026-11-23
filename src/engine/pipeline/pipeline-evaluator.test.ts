import { describe, it, expect } from "bun:test";
import {
  evaluateConfiguration,
  getActiveBanners,
  getActiveTabActions,
} from "./pipeline-evaluator";
import type { PageEvaluationContext } from "../context/page-context";
import { configurationSchema, type Configuration } from "../../schema/configuration";
import type { Label } from "../../schema/labeler-rules";

const ctx: PageEvaluationContext = {
  hostname: "staging.example.com",
  pathname: "/",
  search: "",
  cookies: {},
  localStorage: {},
  sessionStorage: {},
};

const stagingConfig: Configuration = configurationSchema.parse({
  id: "staging",
  name: "STAGING",
  triggers: [{ type: "domain", pattern: "staging.example.com" }],
  actions: [
    { type: "banner", position: "top", color: "#FFA500", content: "STAGING" },
    { type: "tab_title", mode: "prefix", text: "[STG] " },
  ],
});

const legacyLabel: Label = {
  id: "legacy",
  name: "Legacy Staging",
  isActive: true,
  rules: [
    { dataSource: "hostname", accessor: "", operator: "contains", value: "staging" },
  ],
  uiLabels: {
    banners: [
      {
        type: "top_banner",
        color: "#00F",
        opacity: 1,
        content: { type: "static", text: "LEGACY" },
        bannerSize: "40px",
        textSize: "14px",
        textFont: "sans-serif",
      },
      {
        type: "browser_tab",
        color: "#00F",
        opacity: 1,
        content: { type: "static", text: "[LEGACY]" },
        bannerSize: "",
        textSize: "",
        textFont: "",
      },
    ],
  },
};

describe("Finding 1: configuration with no triggers must not match every page", () => {
  // Spec (specs/spec.md, specs/01-trigger/spec.md): triggers are 1:m (required);
  // if no trigger evaluates to true the configuration halts.
  const emptyProd = configurationSchema.parse({
    id: "prod",
    name: "PROD",
    triggers: [],
    actions: [{ type: "banner", position: "top", color: "#F00", content: "PRODUCTION" }],
  });

  it("evaluateConfiguration returns false when triggers is empty and there are no legacy rules", () => {
    expect(evaluateConfiguration(emptyProd, ctx)).toBe(false);
  });

  it("an empty-trigger configuration at the top of the list does not render or shadow lower configurations", () => {
    const banners = getActiveBanners([emptyProd, stagingConfig], ctx);
    expect(banners.map((b) => b.text)).toEqual(["STAGING"]);
    const tabs = getActiveTabActions([emptyProd, stagingConfig], ctx);
    expect(tabs.map((t) => t.text)).toEqual(["[STG] "]);
  });
});

describe("Finding 2: configuration stored without a triggers key must respect enabled: false", () => {
  const disabledNoTriggers = {
    id: "x",
    name: "X",
    enabled: false,
    actions: [
      { type: "banner", position: "top", color: "#F00", content: "X BANNER" },
      { type: "tab_title", mode: "prefix", text: "[X] " },
    ],
  } as unknown as Configuration;

  it("getActiveBanners does not render a disabled configuration that has no triggers key", () => {
    expect(getActiveBanners([disabledNoTriggers], ctx)).toEqual([]);
  });

  it("getActiveTabActions does not apply a disabled configuration that has no triggers key", () => {
    expect(getActiveTabActions([disabledNoTriggers], ctx)).toEqual([]);
  });

  it("a configuration without a triggers key does not shadow lower configurations", () => {
    const enabledNoTriggers = { ...disabledNoTriggers, enabled: true } as unknown as Configuration;
    const banners = getActiveBanners([enabledNoTriggers, stagingConfig], ctx);
    expect(banners.map((b) => b.text)).toEqual(["STAGING"]);
  });
});

describe("Backwards compatibility: legacy labeler_rules labels", () => {
  it("raw legacy label (no triggers key) still matches and renders its uiLabels banners", () => {
    const banners = getActiveBanners([legacyLabel], ctx);
    expect(banners.map((b) => b.text)).toContain("LEGACY");
    const tabs = getActiveTabActions([legacyLabel], ctx);
    expect(tabs.map((t) => t.text)).toEqual(["[LEGACY]"]);
  });

  it("legacy label normalized through configurationSchema (triggers defaulted to []) still matches", () => {
    const normalized = configurationSchema.parse(legacyLabel);
    expect(normalized.triggers).toEqual([]);
    const banners = getActiveBanners([normalized], ctx);
    expect(banners.map((b) => b.text)).toContain("LEGACY");
  });

  it("legacy label whose rules do not match is skipped", () => {
    const other = { ...legacyLabel, rules: [{ ...legacyLabel.rules[0], value: "prod" }] };
    expect(getActiveBanners([other], ctx)).toEqual([]);
    expect(getActiveBanners([configurationSchema.parse(other)], ctx)).toEqual([]);
  });

  it("inactive legacy label is skipped", () => {
    expect(getActiveBanners([{ ...legacyLabel, isActive: false }], ctx)).toEqual([]);
  });
});

describe("Disabled actions (multiple-actions spec §3, Disabling Actions)", () => {
  const config = configurationSchema.parse({
    id: "partly-off",
    name: "PARTLY OFF",
    triggers: [{ type: "domain", pattern: "staging.example.com" }],
    actions: [
      { type: "banner", position: "top", color: "#F00", content: "OFF BANNER", isActive: false },
      { type: "banner", position: "bottom", color: "#0F0", content: "ON BANNER" },
      { type: "tab_title", mode: "prefix", text: "[OFF] ", isActive: false },
      { type: "tab_title", mode: "suffix", text: " [ON]", isActive: true },
    ],
  });

  it("skips banners with isActive: false and keeps the others", () => {
    expect(getActiveBanners([config], ctx).map((b) => b.text)).toEqual(["ON BANNER"]);
  });

  it("skips tab titles with isActive: false and keeps the others", () => {
    expect(getActiveTabActions([config], ctx).map((t) => t.text)).toEqual([" [ON]"]);
  });

  it("skips page borders and corner badges with isActive: false", () => {
    const visuals = configurationSchema.parse({
      id: "visuals",
      name: "VISUALS",
      triggers: [{ type: "domain", pattern: "staging.example.com" }],
      actions: [
        { type: "page_border", color: "#F00", width: "4px", isActive: false },
        { type: "corner_badge", corner: "top-right", text: "OFF BADGE", isActive: false },
        { type: "corner_badge", corner: "bottom-left", text: "ON BADGE" },
      ],
    });
    const resolved = getActiveBanners([visuals], ctx);
    expect(resolved).toHaveLength(1);
    expect(resolved[0].text).toBe("ON BADGE");
  });

  it("keeps isActive missing when the stored action has no isActive key", () => {
    expect("isActive" in config.actions[1]).toBe(false);
  });

  it("a configuration whose actions are all off still wins and shadows lower configurations", () => {
    const allOff = configurationSchema.parse({
      id: "all-off",
      name: "ALL OFF",
      triggers: [{ type: "domain", pattern: "staging.example.com" }],
      actions: [{ type: "banner", position: "top", color: "#F00", content: "X", isActive: false }],
    });
    expect(getActiveBanners([allOff, stagingConfig], ctx)).toEqual([]);
  });
});
