import { describe, it, expect } from "bun:test";
import {
  evaluateConfiguration,
  getActiveBanners,
  getActiveTabActions,
} from "./pipeline-evaluator";
import type { PageEvaluationContext } from "../context/page-context";
import { configurationSchema, type Configuration } from "../../schema/configuration";

const ctx: PageEvaluationContext = {
  hostname: "staging.example.com",
  pathname: "/",
  search: "",
  href: "https://staging.example.com/",
};

const stagingConfig: Configuration = configurationSchema.parse({
  id: "staging",
  name: "STAGING",
  triggers: [{ type: "host", pattern: "staging.example.com" }],
  actions: [
    { type: "banner", position: "top", color: "#FFA500", text: "STAGING" },
    { type: "browser-tab", mode: "prefix", text: "[STG] " },
  ],
});

describe("Empty triggers defensive behavior", () => {
  const emptyProd = {
    id: "prod",
    name: "PROD",
    triggers: [],
    actions: [{ type: "banner", position: "top", color: "#F00", text: "PRODUCTION" }],
  } as unknown as Configuration;

  it("evaluateConfiguration returns false when triggers is empty", () => {
    expect(evaluateConfiguration(emptyProd, ctx)).toBe(false);
  });

  it("an empty-trigger configuration at the top of the list does not render or shadow lower configurations", () => {
    const banners = getActiveBanners([emptyProd, stagingConfig], ctx);
    expect(banners.map((b) => b.text)).toEqual(["STAGING"]);
    const tabs = getActiveTabActions([emptyProd, stagingConfig], ctx);
    expect(tabs.map((t) => t.text)).toEqual(["[STG] "]);
  });
});

describe("Disabled configurations respect enabled: false", () => {
  const disabledConfig: Configuration = {
    id: "x",
    name: "X",
    enabled: false,
    triggers: [{ type: "host", pattern: "staging.example.com" }],
    actions: [
      { type: "banner", position: "top", color: "#F00", text: "X BANNER" },
      { type: "browser-tab", mode: "prefix", text: "[X] " },
    ],
  };

  it("getActiveBanners does not render a disabled configuration", () => {
    expect(getActiveBanners([disabledConfig], ctx)).toEqual([]);
  });

  it("getActiveTabActions does not apply a disabled configuration", () => {
    expect(getActiveTabActions([disabledConfig], ctx)).toEqual([]);
  });

  it("a disabled configuration does not shadow lower configurations", () => {
    const banners = getActiveBanners([disabledConfig, stagingConfig], ctx);
    expect(banners.map((b) => b.text)).toEqual(["STAGING"]);
  });
});

describe("Disabled actions (multiple-actions spec §3, Disabling Actions)", () => {
  const config = configurationSchema.parse({
    id: "partly-off",
    name: "PARTLY OFF",
    triggers: [{ type: "host", pattern: "staging.example.com" }],
    actions: [
      { type: "banner", position: "top", color: "#F00", text: "OFF BANNER", enabled: false },
      { type: "banner", position: "bottom", color: "#0F0", text: "ON BANNER" },
      { type: "browser-tab", mode: "prefix", text: "[OFF] ", enabled: false },
      { type: "browser-tab", mode: "suffix", text: " [ON]", enabled: true },
    ],
  });

  it("skips banners with enabled: false and keeps the others", () => {
    expect(getActiveBanners([config], ctx).map((b) => b.text)).toEqual(["ON BANNER"]);
  });

  it("skips browser-tab actions with enabled: false and keeps the others", () => {
    expect(getActiveTabActions([config], ctx).map((t) => t.text)).toEqual([" [ON]"]);
  });

  it("skips page-border and corner-badge actions with enabled: false", () => {
    const visuals = configurationSchema.parse({
      id: "visuals",
      name: "VISUALS",
      triggers: [{ type: "host", pattern: "staging.example.com" }],
      actions: [
        { type: "page-border", color: "#F00", width: 4, enabled: false },
        { type: "corner-badge", corner: "top-right", text: "OFF BADGE", enabled: false },
        { type: "corner-badge", corner: "bottom-left", text: "ON BADGE" },
      ],
    });
    const resolved = getActiveBanners([visuals], ctx);
    expect(resolved).toHaveLength(1);
    expect(resolved[0].text).toBe("ON BADGE");
  });

  it("keeps enabled omitted when the stored action has no enabled key", () => {
    expect("enabled" in config.actions![1]).toBe(false);
  });

  it("a configuration whose actions are all off still wins and shadows lower configurations", () => {
    const allOff = configurationSchema.parse({
      id: "all-off",
      name: "ALL OFF",
      triggers: [{ type: "host", pattern: "staging.example.com" }],
      actions: [{ type: "banner", position: "top", color: "#F00", text: "X", enabled: false }],
    });
    expect(getActiveBanners([allOff, stagingConfig], ctx)).toEqual([]);
  });
});

describe("browser-tab default mode is prefix", () => {
  it("defaults browser-tab mode to prefix when mode is omitted", () => {
    const cfg = configurationSchema.parse({
      id: "tab-default",
      name: "Tab Default",
      triggers: [{ type: "host", pattern: "staging.example.com" }],
      actions: [{ type: "browser-tab", text: "[STG]" }],
    });
    const tabs = getActiveTabActions([cfg], ctx);
    expect(tabs).toHaveLength(1);
    expect(tabs[0].mode).toBe("prefix");
    expect(tabs[0].groupTab).toBe(false);
  });
});
