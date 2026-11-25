import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import type { Mock } from "bun:test";
import { resolveActionToBanner } from "./banner-resolver";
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
    actions: [{ type: "diagonal_banner", content: "PROD", ...action }],
  });
  return resolveActionToBanner(conf.actions[0], conf, ctx);
}

let warn: Mock<typeof console.warn>;
beforeEach(() => {
  warn = spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => warn.mockRestore());

describe("resolveActionToBanner: diagonal_banner (spec 04-action/diagonal-banner)", () => {
  test("only content: every default applies", () => {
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

  test("user values are kept; bare numbers mean px", () => {
    const resolved = resolve({
      corner: "bottom-left",
      color: "#1565c0",
      textColor: "#000000",
      opacity: 0.5,
      textFont: "monospace",
      textSize: "16",
      height: 40,
      angle: 30.5,
      distanceFromCorner: "0",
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

  test("text is interpolated", () => {
    expect(resolve({ content: "PROD {{$REGION}}" })!.text).toBe("PROD us-east-1");
  });

  test("an unknown corner falls back to top-right", () => {
    expect(resolve({ corner: "middle" })!.banner.corner).toBe("top-right");
  });

  test("angle outside 0–90 is clamped and warned; the action is not changed", () => {
    const conf = configurationSchema.parse({
      id: "c1",
      name: "Conf",
      actions: [{ type: "diagonal_banner", content: "X", angle: 120 }],
    });
    const resolved = resolveActionToBanner(conf.actions[0], conf, ctx);
    expect(resolved!.banner.angle).toBe(90);
    expect(conf.actions[0].angle).toBe(120);
    expect(warn).toHaveBeenCalled();

    expect(resolve({ angle: -5 })!.banner.angle).toBe(0);
  });

  test("negative distance is used as 0 with a warning", () => {
    expect(resolve({ distanceFromCorner: "-10px" })!.banner.distanceFromCorner).toBe(0);
    expect(warn).toHaveBeenCalled();
  });

  test("bad height (zero, negative, other unit) uses the default with a warning", () => {
    for (const height of ["0px", "-4px", "2em", "abc"]) {
      warn.mockClear();
      expect(resolve({ height })!.banner.height).toBe("32px");
      expect(warn).toHaveBeenCalled();
    }
  });

  test("a non-px distance uses the default", () => {
    expect(resolve({ distanceFromCorner: "10%" })!.banner.distanceFromCorner).toBe(48);
  });

  test("pulse and flash are ignored", () => {
    const banner = resolve({ pulse: true, flash: true })!.banner;
    expect(banner.pulse).toBeFalsy();
    expect(banner.flash).toBeFalsy();
  });
});

describe("configuration schema: compatibility", () => {
  test("a corner badge with style ribbon still parses", () => {
    const conf = configurationSchema.parse({
      id: "c1",
      name: "Conf",
      actions: [{ type: "corner_badge", content: "UAT", style: "ribbon" }],
    });
    expect(resolveActionToBanner(conf.actions[0], conf, ctx)!.banner.type).toBe("corner_banner");
  });

  test("a top banner with a string height resolves as before", () => {
    const conf = configurationSchema.parse({
      id: "c1",
      name: "Conf",
      actions: [{ type: "banner", content: "X", height: "40px" }],
    });
    expect(resolveActionToBanner(conf.actions[0], conf, ctx)!.banner.height).toBe("40px");
  });
});
