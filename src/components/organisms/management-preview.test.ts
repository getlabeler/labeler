import { describe, it, expect } from "bun:test";
import { makePreview, shownOrder } from "./management-preview";
import type { Configuration } from "../../schema";

const conf = (id: string, name = id): Configuration => ({
  id,
  name,
  triggers: [{ type: "host", pattern: `${id}.example.com` }],
  extractions: [],
  transformations: [],
  actions: [],
});

const a = conf("a");
const b = conf("b");
const c = conf("c");
const ids = (list: Configuration[]) => list.map((config) => config.id);

describe("Management View lift preview", () => {
  it("shows the previewed order for the stored list it was made from", () => {
    const stored = [a, b, c];
    const preview = makePreview(["b", "a", "c"], stored);
    expect(ids(shownOrder(stored, preview))).toEqual(["b", "a", "c"]);
  });

  it("shows the stored order when there is no preview", () => {
    expect(ids(shownOrder([a, b, c], null))).toEqual(["a", "b", "c"]);
  });

  it("ignores a preview made before another window changed the stored order", () => {
    const preview = makePreview(["b", "a", "c"], [a, b, c]);
    expect(ids(shownOrder([c, a, b], preview))).toEqual(["c", "a", "b"]);
  });

  it("ignores a preview made before another window changed a configuration", () => {
    const preview = makePreview(["b", "a", "c"], [a, b, c]);
    const renamed = [a, conf("b", "Renamed"), c];
    expect(ids(shownOrder(renamed, preview))).toEqual(["a", "b", "c"]);
  });
});
