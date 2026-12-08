import { describe, expect, it } from "bun:test";
import type { Extraction } from "../../schema";
import { metaExtractionSchema } from "../../schema";
import type { ExtractionData } from "../molecules/ExtractionRow";
import { editorSourceOf } from "../molecules/extraction-source-types";
import {
  buildExtractions,
  buildFormExtraction,
  extractionRowErrors,
  META_NAME_REQUIRED,
  PATTERN_INVALID,
  rowsFromExtractions,
} from "./configuration-form";

/** Stage 2 Meta Tag source (specs/06-user-interface/spec.md, Stage 2: Meta Tag source). */
const metaRow = (patch: Partial<ExtractionData>): ExtractionData => ({
  source: "meta",
  type: "meta",
  metaName: "user-login",
  targetVariable: "user_name",
  ...patch,
});

describe("buildFormExtraction for meta rows", () => {
  it("writes the standard stored form with a trimmed name, no source and no default attribute", () => {
    const [ext] = buildExtractions([metaRow({ metaName: "  user-login ", defaultValue: "signed out" })]);
    expect(ext).toEqual({ type: "meta", key: "user-login", targetVariable: "user_name", defaultValue: "signed out" });
    expect(ext).not.toHaveProperty("source");
    expect(ext).not.toHaveProperty("metaAttribute");
    expect(metaExtractionSchema.safeParse(ext).success).toBe(true);
  });

  it("writes metaAttribute only for property", () => {
    expect(buildFormExtraction(metaRow({ metaAttribute: "property", metaName: "og:site_name" }))).toMatchObject({
      type: "meta",
      key: "og:site_name",
      metaAttribute: "property",
    });
    const [ext] = buildExtractions([metaRow({ metaAttribute: "name" })]);
    expect(ext).not.toHaveProperty("metaAttribute");
  });

  it("keeps the pattern as typed, removes an empty one, and never writes a jsonPath", () => {
    const [kept] = buildExtractions([metaRow({ pattern: " (a b) ", jsonPath: "x" })]);
    expect(kept).toMatchObject({ pattern: " (a b) " });
    expect(kept).not.toHaveProperty("jsonPath");
    const [cleared] = buildExtractions([metaRow({ pattern: "   ", defaultValue: "" })]);
    expect(cleared).not.toHaveProperty("pattern");
    expect(cleared).not.toHaveProperty("defaultValue");
  });
});

describe("rowsFromExtractions and save round trip for meta", () => {
  it("opens a stored meta extraction as an editable Meta Tag row", () => {
    const stored: Extraction = { id: "m1", type: "meta", key: "og:site_name", metaAttribute: "property", pattern: "(\\w+)", targetVariable: "S" } as Extraction;
    const [row] = rowsFromExtractions([stored]);
    expect(row).toMatchObject({ id: "m1", source: "meta", metaName: "og:site_name", metaAttribute: "property", pattern: "(\\w+)" });
    expect(row.preserved).toBeUndefined();
    expect(editorSourceOf({ type: "META", key: "k", targetVariable: "X" })).toBe("meta");
  });

  it("opening and saving with no changes keeps id, metaAttribute and pattern", () => {
    const stored = [
      { id: "m1", type: "meta", key: "og:site_name", metaAttribute: "property", pattern: "(\\w+)", targetVariable: "S" },
      { id: "m2", type: "meta", key: "user-login", defaultValue: "signed out", targetVariable: "user_name" },
    ] as Extraction[];
    expect(buildExtractions(rowsFromExtractions(stored))).toEqual(stored);
  });

  it("switching a stored property row to name removes metaAttribute", () => {
    const stored = { id: "m1", type: "meta", key: "og:x", metaAttribute: "property", targetVariable: "S" } as Extraction;
    const [row] = rowsFromExtractions([stored]);
    const [saved] = buildExtractions([{ ...row, metaAttribute: "name" }]);
    expect(saved).toEqual({ id: "m1", type: "meta", key: "og:x", targetVariable: "S" });
  });

  it("changing a cookie row to Meta Tag keeps only the id", () => {
    const stored = { id: "c1", type: "cookie", key: "sess", jsonPath: "a", pattern: "(b)", targetVariable: "S" } as Extraction;
    const [row] = rowsFromExtractions([stored]);
    const [saved] = buildExtractions([{ ...row, source: "meta", type: "meta", jsonPath: undefined, pattern: undefined, metaName: "user-login" }]);
    expect(saved).toEqual({ id: "c1", type: "meta", key: "user-login", targetVariable: "S" });
  });
});

describe("extractionRowErrors for meta rows", () => {
  it("an empty or whitespace-only Meta Name blocks save", () => {
    expect(extractionRowErrors([metaRow({ metaName: "" })])).toEqual({ 0: META_NAME_REQUIRED });
    expect(extractionRowErrors([metaRow({ metaName: "   " })])).toEqual({ 0: META_NAME_REQUIRED });
    expect(META_NAME_REQUIRED).toBe("Meta name is required.");
  });

  it("an invalid pattern blocks save, but the name error shows first", () => {
    expect(extractionRowErrors([metaRow({ pattern: "(" })])).toEqual({ 0: PATTERN_INVALID });
    expect(extractionRowErrors([metaRow({ metaName: "", pattern: "(" })])).toEqual({ 0: META_NAME_REQUIRED });
  });

  it("a valid row has no error", () => {
    expect(extractionRowErrors([metaRow({ pattern: "(.+)" })])).toEqual({});
  });
});
