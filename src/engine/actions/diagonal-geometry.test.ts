import { describe, expect, test } from "bun:test";
import { computeDiagonalLayout } from "./diagonal-geometry";

const VIEW = { width: 800, height: 600 };

/** Sorts points so that polygons compare without regard to start vertex or winding. */
function normalized(points: Array<[number, number]>) {
  return points
    .map(([x, y]) => [Math.round(x * 100) / 100, Math.round(y * 100) / 100] as [number, number])
    .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
}

function expectPolygon(actual: Array<[number, number]>, expected: Array<[number, number]>) {
  const a = normalized(actual);
  const e = normalized(expected);
  expect(a.length).toBe(e.length);
  a.forEach(([x, y], i) => {
    expect(x).toBeCloseTo(e[i][0], 1);
    expect(y).toBeCloseTo(e[i][1], 1);
  });
}

describe("computeDiagonalLayout: covered area (spec 04-action/diagonal-banner §1.3)", () => {
  test("distance 0 at 45° draws a corner triangle with legs h·√2", () => {
    const layout = computeDiagonalLayout({ corner: "top-left", angle: 45, distance: 0, thickness: 40, ...VIEW });
    const leg = 40 * Math.SQRT2; // 56.57
    expectPolygon(layout.polygon, [
      [0, 0],
      [leg, 0],
      [0, leg],
    ]);
  });

  test("distance > 0 leaves the corner uncovered (top-right ribbon)", () => {
    const layout = computeDiagonalLayout({ corner: "top-right", angle: 45, distance: 48, thickness: 32, ...VIEW });
    const near = 48 * Math.SQRT2; // 67.88
    const far = 80 * Math.SQRT2; // 113.14
    expectPolygon(layout.polygon, [
      [800 - near, 0],
      [800 - far, 0],
      [800, near],
      [800, far],
    ]);
  });

  test("angle 0 is a full-width strip along the top edge", () => {
    const layout = computeDiagonalLayout({ corner: "top-left", angle: 0, distance: 0, thickness: 28, ...VIEW });
    expectPolygon(layout.polygon, [
      [0, 0],
      [800, 0],
      [800, 28],
      [0, 28],
    ]);
  });

  test("angle 90 is a full-height strip along the right edge for a right corner", () => {
    const layout = computeDiagonalLayout({ corner: "bottom-right", angle: 90, distance: 0, thickness: 28, ...VIEW });
    expectPolygon(layout.polygon, [
      [772, 0],
      [800, 0],
      [800, 600],
      [772, 600],
    ]);
  });

  test("angle 0 at a bottom corner lies along the bottom edge", () => {
    const layout = computeDiagonalLayout({ corner: "bottom-left", angle: 0, distance: 10, thickness: 20, ...VIEW });
    expectPolygon(layout.polygon, [
      [0, 570],
      [800, 570],
      [800, 590],
      [0, 590],
    ]);
  });

  test("a strip entirely outside the viewport draws nothing", () => {
    const layout = computeDiagonalLayout({ corner: "top-left", angle: 45, distance: 5000, thickness: 32, ...VIEW });
    expect(layout.polygon).toEqual([]);
    expect(layout.text).toBeNull();
  });
});

describe("computeDiagonalLayout: text placement and readable direction (§1.4)", () => {
  test("text sits at the middle of the visible centre line, along its full length", () => {
    const layout = computeDiagonalLayout({ corner: "top-left", angle: 0, distance: 0, thickness: 28, ...VIEW });
    expect(layout.text).not.toBeNull();
    expect(layout.text!.x).toBeCloseTo(400, 3);
    expect(layout.text!.y).toBeCloseTo(14, 3);
    expect(layout.text!.length).toBeCloseTo(800, 3);
  });

  test("45° top-left: centre at the midpoint of the visible centre line", () => {
    const layout = computeDiagonalLayout({ corner: "top-left", angle: 45, distance: 0, thickness: 40, ...VIEW });
    // Centre line x + y = 20·√2 → endpoints (28.28, 0) and (0, 28.28).
    expect(layout.text!.x).toBeCloseTo(14.14, 1);
    expect(layout.text!.y).toBeCloseTo(14.14, 1);
    expect(layout.text!.length).toBeCloseTo(40, 1);
  });

  const rotations: Array<[string, number, number]> = [
    ["top-left", 45, -45],
    ["bottom-right", 45, -45],
    ["top-right", 45, 45],
    ["bottom-left", 45, 45],
    ["top-left", 90, -90],
    ["bottom-right", 90, -90],
    ["top-right", 90, 90],
    ["bottom-left", 90, 90],
    ["top-right", 0, 0],
  ];
  for (const [corner, angle, rotation] of rotations) {
    test(`${corner} at ${angle}° rotates the text by ${rotation}°`, () => {
      const layout = computeDiagonalLayout({
        corner: corner as "top-left",
        angle,
        distance: 0,
        thickness: 30,
        ...VIEW,
      });
      expect(layout.text!.rotation).toBeCloseTo(rotation, 5);
    });
  }
});
