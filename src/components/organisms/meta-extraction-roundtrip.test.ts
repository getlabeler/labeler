import { describe, expect, it } from "bun:test";
import type { Extraction } from "../../schema";
import { buildExtractions, rowsFromExtractions } from "./configuration-form";
import { evaluateTabContext } from "../../engine/tab-context/tab-context";
import { recordPageData } from "../../engine/context/page-context";

/** Meta extractions keep their stored fields through an unchanged save, and Tab Context reasons (specs/02-extract/meta-tag). */
const roundTrip = (stored: Extraction[]) => buildExtractions(rowsFromExtractions(stored));

describe("metaAttribute survives an unchanged save", () => {
  it("an unknown metaAttribute from a newer version is kept (read-only row)", () => {
    const stored = [{ id: "m", type: "meta", key: "x", metaAttribute: "itemprop", targetVariable: "V" }] as Extraction[];
    expect(roundTrip(stored)).toEqual(stored);
  });

  it("an explicit metaAttribute name is kept", () => {
    const stored = [{ id: "m", type: "meta", key: "x", metaAttribute: "name", targetVariable: "V" }] as Extraction[];
    expect(roundTrip(stored)).toEqual(stored);
  });
});

describe("a stored jsonPath on a meta extraction is kept", () => {
  it("open and save with no changes keeps jsonPath", () => {
    const stored = [{ id: "m", type: "meta", key: "k", jsonPath: "a.b", targetVariable: "V" }] as Extraction[];
    expect(roundTrip(stored)).toEqual(stored);
  });
});

describe("legacy source form", () => {
  it("a legacy source: meta opens as a Meta Tag row and saves as type", () => {
    const stored = [{ id: "m", source: "meta", key: "user-login", targetVariable: "U" }] as Extraction[];
    expect(roundTrip(stored)).toEqual([{ id: "m", type: "meta", key: "user-login", targetVariable: "U" }]);
  });
});

describe("Tab Context names the missing meta element for every spelling of the type", () => {
  const ctx = {
    href: "https://github.com/",
    hostname: "github.com",
    pathname: "/",
    search: "",
    data: recordPageData({ metaName: { "user-login": "octocat" } }),
  };
  const triggers = [{ type: "domain" as const, pattern: "github.com", matchType: "exact" as const }];

  it.each([
    [{ type: "meta", key: "missing", targetVariable: "A" }, 'No <meta name="missing"> with content in the page head.'],
    [{ type: "Meta", key: "missing", targetVariable: "A" }, 'No <meta name="missing"> with content in the page head.'],
    [{ source: "meta", key: "missing", targetVariable: "A" }, 'No <meta name="missing"> with content in the page head.'],
    [
      { type: "meta", key: "og:x", metaAttribute: "property", targetVariable: "A" },
      'No <meta property="og:x"> with content in the page head.',
    ],
  ])("%o", (ext, reason) => {
    const res = evaluateTabContext({ triggers, extractions: [ext as Extraction] }, ctx, 1);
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

describe("metaAttribute belongs to meta rows only", () => {
  it("a stored metaAttribute on a cookie extraction is kept on an unchanged save", () => {
    const stored = [{ id: "c", type: "cookie", key: "sess", metaAttribute: "property", targetVariable: "S" }] as Extraction[];
    expect(roundTrip(stored)).toEqual(stored);
  });
});
