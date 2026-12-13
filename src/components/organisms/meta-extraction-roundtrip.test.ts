import { describe, expect, it } from "bun:test";
import type { Extraction, Trigger } from "../../schema";
import { buildExtractions, rowsFromExtractions } from "./configuration-form";
import { evaluateTabContext } from "../../engine/tab-context/tab-context";
import { recordPageData } from "../../engine/context/page-context";

/** Meta extractions keep their stored fields through an unchanged save, and Tab Context reasons (specs/02-extract/meta-tag). */
const roundTrip = (stored: Extraction[]) => buildExtractions(rowsFromExtractions(stored));

describe("attribute survives an unchanged save", () => {
  it("an unknown attribute from a newer version is kept (read-only row)", () => {
    const stored = [
      { id: "m", type: "meta", key: "x", attribute: "itemprop" as unknown as "name", targetVariable: "V" },
    ] satisfies Extraction[];
    expect(roundTrip(stored)).toEqual(stored);
  });

  it("an explicit attribute name is kept", () => {
    const stored: Extraction[] = [{ id: "m", type: "meta", key: "x", attribute: "name", targetVariable: "V" }];
    expect(roundTrip(stored)).toEqual(stored);
  });
});

describe("a stored jsonPath on a meta extraction is kept", () => {
  it("open and save with no changes keeps jsonPath", () => {
    const stored: Extraction[] = [{ id: "m", type: "meta", key: "k", jsonPath: "a.b", targetVariable: "V" }];
    expect(roundTrip(stored)).toEqual(stored);
  });
});

describe("Tab Context names the missing meta element", () => {
  const ctx = {
    href: "https://github.com/",
    hostname: "github.com",
    pathname: "/",
    search: "",
    data: recordPageData({ metaName: { "user-login": "octocat" } }),
  };
  const triggers: [Trigger] = [{ type: "host", pattern: "github.com" }];

  it.each<[Extraction, string]>([
    [{ type: "meta", key: "missing", targetVariable: "A" }, 'No <meta name="missing"> with content in the page head.'],
    [
      { type: "meta", key: "og:x", attribute: "property", targetVariable: "A" },
      'No <meta property="og:x"> with content in the page head.',
    ],
  ])("%o", (ext, reason) => {
    const res = evaluateTabContext({ triggers, extractions: [ext] }, ctx, 1);
    expect(res.variables).toEqual([{ name: "A", state: "missing", reason }]);
  });

  it("a found meta value is shown", () => {
    const res = evaluateTabContext(
      { triggers, extractions: [{ type: "meta", key: "user-login", targetVariable: "U" }] },
      ctx,
      1
    );
    expect(res.variables).toEqual([{ name: "U", state: "value", value: "octocat" }]);
  });
});
