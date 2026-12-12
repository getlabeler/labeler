import { describe, expect, test } from "bun:test";
import { actionSchema, configurationSchema, triggerSchema } from "./configuration";
import { ACTION_DEFAULTS, isEnabled, LIBRARY_KEY, SCHEMA_VERSION, VALIDATED_COPY_VERSION } from "./values";

describe("v1 trigger, action, configuration schemas & defaults", () => {
  test("exports canonical constants, isEnabled helper, and centralized defaults", () => {
    expect(SCHEMA_VERSION).toBe(1);
    expect(LIBRARY_KEY).toBe("library");
    expect(VALIDATED_COPY_VERSION).toBe(2);
    expect(isEnabled({})).toBe(true);
    expect(isEnabled({ enabled: true })).toBe(true);
    expect(isEnabled({ enabled: false })).toBe(false);
    expect(ACTION_DEFAULTS["corner-badge"].color).toBe("#2e7d32");
    expect(ACTION_DEFAULTS["browser-tab"].mode).toBe("prefix");
    expect(ACTION_DEFAULTS.banner.textSize).toBe(14);
    expect(ACTION_DEFAULTS["page-border"].style).toBe("solid");
    expect(ACTION_DEFAULTS["page-border"].width).toBe(4);
    expect(ACTION_DEFAULTS["diagonal-banner"]).toMatchObject({
      height: 32,
      angle: 45,
      distanceFromCorner: 48,
      textSize: 14,
    });
  });

  test("validates canonical host and regex triggers strictly", () => {
    expect(triggerSchema.safeParse({ type: "host", pattern: "app.example.com", includeSubdomains: true }).success).toBe(true);
    expect(triggerSchema.safeParse({ type: "regex", pattern: "^/admin", target: "path", caseSensitive: true }).success).toBe(true);

    for (const bad of [
      { type: "host", pattern: "   " },
      { type: "host", pattern: "app.example.com", caseSensitive: true },
      { type: "domain", pattern: "app.example.com" },
      { type: "wildcard", pattern: "*.example.com" },
      { type: "regex", pattern: "^/admin", target: "query" },
    ]) {
      expect(triggerSchema.safeParse(bad).success).toBe(false);
    }
  });

  test("validates all 5 kebab-case action variants and numeric bounds strictly", () => {
    const valid = [
      { id: "a1", type: "banner", text: "PROD", position: "top", positionMode: "push-content", height: 36, textSize: 14 },
      { id: "a2", type: "diagonal-banner", text: "STAGING", corner: "top-left", height: 32, angle: 0, distanceFromCorner: 0, textSize: 14 },
      { type: "diagonal-banner", text: "STAGING", angle: 90 },
      { type: "corner-badge", text: "DEV", corner: "bottom-right", opacity: 0.9 },
      { type: "page-border", color: "#dc2626", width: 4, style: "dashed", opacity: 1, pulse: true, pulseDuration: 2, flash: false },
      { type: "browser-tab", text: "[PROD] ", mode: "prefix", color: "#dc2626", groupTab: true, enabled: false },
    ];
    for (const act of valid) {
      expect(actionSchema.safeParse(act).success).toBe(true);
    }

    const invalid = [
      { type: "banner", content: "OLD" },
      { type: "banner", text: "   " },
      { type: "banner", text: "X", height: 0 },
      { type: "banner", text: "X", textSize: -1 },
      { type: "diagonal-banner", text: "X", angle: -1 },
      { type: "diagonal-banner", text: "X", angle: 91 },
      { type: "diagonal-banner", text: "X", distanceFromCorner: -1 },
      { type: "page-border", width: "4px" },
      { type: "page-border", style: "dotted" },
      { type: "page_border", width: 4 },
      { type: "corner_badge", text: "X" },
      { type: "tab_title", text: "X" },
      { type: "ribbon", text: "X" },
      { type: "browser-tab", text: "X", isActive: true },
    ];
    for (const act of invalid) {
      expect(actionSchema.safeParse(act).success).toBe(false);
    }
  });

  test("requires non-blank id and name, at least 1 trigger, and rejects legacy/unknown configuration fields", () => {
    expect(
      configurationSchema.safeParse({
        id: "c1",
        name: "Valid",
        triggers: [{ type: "host", pattern: "a.test" }],
      }).success
    ).toBe(true);

    for (const bad of [
      { id: "   ", name: "Valid", triggers: [{ type: "host", pattern: "a.test" }] },
      { id: "c1", name: "   ", triggers: [{ type: "host", pattern: "a.test" }] },
      { id: "c1", name: "No triggers", triggers: [] },
      { id: "c1", name: "Legacy flag", isActive: true, triggers: [{ type: "host", pattern: "a.test" }] },
      { id: "c1", name: "Legacy rules", rules: [], triggers: [{ type: "host", pattern: "a.test" }] },
    ]) {
      expect(configurationSchema.safeParse(bad).success).toBe(false);
    }
  });
});
