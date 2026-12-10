import { describe, expect, it } from "bun:test";
import {
  mapToChromeTabGroupColor,
  TAB_GROUP_COLOR_PALETTE,
  type ChromeTabGroupColor,
} from "./tab-group-color";

describe("mapToChromeTabGroupColor (tab-title spec §1.6)", () => {
  it("matches all nine native tab group color names directly (case-insensitive, trimmed)", () => {
    const names: Array<[string, ChromeTabGroupColor]> = [
      ["grey", "grey"],
      ["gray", "grey"],
      ["  GRAY  ", "grey"],
      ["blue", "blue"],
      ["RED", "red"],
      ["yellow", "yellow"],
      ["green", "green"],
      ["pink", "pink"],
      ["purple", "purple"],
      ["cyan", "cyan"],
      ["orange", "orange"],
    ];
    for (const [input, expected] of names) {
      expect(mapToChromeTabGroupColor(input)).toBe(expected);
    }
  });

  it("maps every reference palette hex and every UI preset swatch to its own group color", () => {
    for (const [groupColor, hex] of Object.entries(TAB_GROUP_COLOR_PALETTE) as Array<[ChromeTabGroupColor, string]>) {
      expect(mapToChromeTabGroupColor(hex)).toBe(groupColor);
    }

    // Presets from src/components/organisms/ActionEditor.tsx
    const uiPresets: Array<[string, ChromeTabGroupColor]> = [
      ["#06b6d4", "cyan"],
      ["#3b82f6", "blue"],
      ["#ef4444", "red"],
      ["#10b981", "green"],
      ["#eab308", "yellow"],
      ["#f97316", "orange"],
      ["#a855f7", "purple"],
      ["#ec4899", "pink"],
      ["#6b7280", "grey"],
    ];
    for (const [hex, expected] of uiPresets) {
      expect(mapToChromeTabGroupColor(hex)).toBe(expected);
    }
  });

  it("maps arbitrary 6-digit hex colors (including dark reds and docs/recipe colors) to the nearest group color", () => {
    const cases: Array<[string, ChromeTabGroupColor]> = [
      ["#D32F2F", "red"],
      ["#B71C1C", "red"],
      ["#991B1B", "red"],
      ["#ff0000", "red"],
      ["#dc2626", "red"],
      ["#ef4444", "red"],
      ["#F57C00", "orange"],
      ["#2e7d32", "green"],
      ["#4CAF50", "green"],
      ["#1976D2", "blue"],
      ["#7B1FA2", "purple"],
      ["#FFEB3B", "yellow"],
      ["#000000", "grey"],
      ["#ffffff", "grey"],
      ["#808080", "grey"],
    ];
    for (const [input, expected] of cases) {
      expect(mapToChromeTabGroupColor(input)).toBe(expected);
    }
  });

  it("parses 3-digit, 4-digit, and 8-digit hex colors", () => {
    expect(mapToChromeTabGroupColor("#f00")).toBe("red");
    expect(mapToChromeTabGroupColor("#0f0")).toBe("green");
    expect(mapToChromeTabGroupColor("#00f")).toBe("blue");
    expect(mapToChromeTabGroupColor("#ff0")).toBe("yellow");
    expect(mapToChromeTabGroupColor("#0ff")).toBe("cyan");
    expect(mapToChromeTabGroupColor("#000")).toBe("grey");
    expect(mapToChromeTabGroupColor("#fff")).toBe("grey");
    expect(mapToChromeTabGroupColor("#f008")).toBe("red");
    expect(mapToChromeTabGroupColor("#D32F2FCC")).toBe("red");
  });

  it("parses rgb() and rgba() in comma and CSS Color 4 space syntax", () => {
    expect(mapToChromeTabGroupColor("rgb(255,0,0)")).toBe("red");
    expect(mapToChromeTabGroupColor("rgb(211, 47, 47)")).toBe("red");
    expect(mapToChromeTabGroupColor("rgba(245, 124, 0, 0.8)")).toBe("orange");
    expect(mapToChromeTabGroupColor("rgb(46 125 50)")).toBe("green");
    expect(mapToChromeTabGroupColor("rgb(25 118 210 / 50%)")).toBe("blue");
    expect(mapToChromeTabGroupColor("rgb(100%, 0%, 0%)")).toBe("red");
  });

  it("parses hsl() and hsla() in comma and CSS Color 4 space syntax", () => {
    expect(mapToChromeTabGroupColor("hsl(0, 100%, 50%)")).toBe("red");
    expect(mapToChromeTabGroupColor("hsl(120, 60%, 35%)")).toBe("green");
    expect(mapToChromeTabGroupColor("hsla(215, 80%, 50%, 0.7)")).toBe("blue");
    expect(mapToChromeTabGroupColor("hsl(30deg 95% 48% / 0.9)")).toBe("orange");
    expect(mapToChromeTabGroupColor("hsl(0.75turn 70% 50%)")).toBe("purple");
  });

  it("parses standard CSS named colors", () => {
    expect(mapToChromeTabGroupColor("darkred")).toBe("red");
    expect(mapToChromeTabGroupColor("crimson")).toBe("red");
    expect(mapToChromeTabGroupColor("darkorange")).toBe("orange");
    expect(mapToChromeTabGroupColor("gold")).toBe("yellow");
    expect(mapToChromeTabGroupColor("forestgreen")).toBe("green");
    expect(mapToChromeTabGroupColor("teal")).toBe("cyan");
    expect(mapToChromeTabGroupColor("aqua")).toBe("cyan");
    expect(mapToChromeTabGroupColor("navy")).toBe("blue");
    expect(mapToChromeTabGroupColor("rebeccapurple")).toBe("purple");
    expect(mapToChromeTabGroupColor("hotpink")).toBe("pink");
    expect(mapToChromeTabGroupColor("black")).toBe("grey");
    expect(mapToChromeTabGroupColor("white")).toBe("grey");
  });

  it("falls back to cyan for empty or unparseable inputs", () => {
    const invalid = [
      "",
      "   ",
      "not-a-color",
      "#12",
      "#12345",
      "#1234567",
      "#gggggg",
      "rgb(255, 0)",
      "rgb(foo, 0, 0)",
      "rgb(255, 0, 0 / 0.5)",
      "rgb(255, 0, 0, bad)",
      "hsl(0, 100)",
      "hsl(0, 100, 50%)",
    ];
    for (const input of invalid) {
      expect(mapToChromeTabGroupColor(input)).toBe("cyan");
    }
  });
});
