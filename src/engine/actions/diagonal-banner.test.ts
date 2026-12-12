import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import type { Mock } from "bun:test";
import { resolveActionToBanner } from "./banner-resolver";
import { resolveDiagonalSettings } from "./diagonal-banner";
import { configurationSchema } from "../../schema/configuration";
import type { PageEvaluationContext } from "../context/page-context";

const ctx: PageEvaluationContext = {
  hostname: "app.example.com",
  pathname: "/",
  search: "",
  href: "https://app.example.com/",
  variables: { REGION: "us-east-1" },
};

function resolve(action: Record<string, unknown>) {
  const conf = configurationSchema.parse({
    id: "c1",
    name: "Conf",
    triggers: [{ type: "host", pattern: "app.example.com" }],
    actions: [{ type: "diagonal-banner", text: "PROD", ...action }],
  });
  return resolveActionToBanner(conf.actions![0], conf, ctx);
}

let warn: Mock<typeof console.warn>;
beforeEach(() => {
  warn = spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => warn.mockRestore());

describe("resolveActionToBanner: diagonal-banner (spec 04-action/diagonal-banner)", () => {
  test("only text: every default applies", () => {
    const resolved = resolve({});
    expect(resolved).not.toBeNull();
    expect(resolved!.text).toBe("PROD");
    expect(resolved!.banner).toMatchObject({
      type: "diagonal_banner",
      corner: "top-right",
      color: "#dc2626",
      textColor: "#ffffff",
      opacity: 1,
      textFont: "sans-serif",
      textSize: "14px",
      height: "32px",
      angle: 45,
      distanceFromCorner: 48,
    });
    expect(warn).not.toHaveBeenCalled();
  });

  test("user numeric values are kept and formatted as px", () => {
    const resolved = resolve({
      corner: "bottom-left",
      color: "#1565c0",
      textColor: "#000000",
      opacity: 0.5,
      textFont: "monospace",
      textSize: 16,
      height: 40,
      angle: 30.5,
      distanceFromCorner: 0,
    });
    expect(resolved!.banner).toMatchObject({
      corner: "bottom-left",
      color: "#1565c0",
      textColor: "#000000",
      opacity: 0.5,
      textFont: "monospace",
      textSize: "16px",
      height: "40px",
      angle: 30.5,
      distanceFromCorner: 0,
    });
  });

  test("text is interpolated with {{$VAR}}", () => {
    expect(resolve({ text: "PROD {{$REGION}}" })!.text).toBe("PROD us-east-1");
  });

  test("defensive runtime guards clamp out-of-range values when bypassing schema", () => {
    expect(resolveDiagonalSettings({ corner: "middle" }).corner).toBe("top-right");

    expect(resolveDiagonalSettings({ angle: 120 }).angle).toBe(90);
    expect(warn).toHaveBeenCalled();
    warn.mockClear();

    expect(resolveDiagonalSettings({ angle: -5 }).angle).toBe(0);
    expect(warn).toHaveBeenCalled();
    warn.mockClear();

    expect(resolveDiagonalSettings({ distanceFromCorner: -10 }).distanceFromCorner).toBe(0);
    expect(warn).toHaveBeenCalled();
    warn.mockClear();

    for (const bad of [0, -4, Number.NaN, "32px"]) {
      warn.mockClear();
      expect(resolveDiagonalSettings({ height: bad }).height).toBe(32);
      expect(warn).toHaveBeenCalled();
    }
  });
});

describe("configuration schema: strict v1 banner numeric height", () => {
  test("a top banner with a numeric height resolves as px string", () => {
    const conf = configurationSchema.parse({
      id: "c1",
      name: "Conf",
      triggers: [{ type: "host", pattern: "app.example.com" }],
      actions: [{ type: "banner", text: "X", height: 40 }],
    });
    expect(resolveActionToBanner(conf.actions![0], conf, ctx)!.banner.height).toBe("40px");
  });
});
