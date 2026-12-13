import { describe, expect, it } from "bun:test";
import { extractionSchema, type Extraction } from "../../schema";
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
  it("writes the canonical v1 stored form with a trimmed name and no default attribute", () => {
    const [ext] = buildExtractions([metaRow({ metaName: "  user-login ", defaultValue: "signed out" })]);
    expect(ext).toEqual({ type: "meta", key: "user-login", targetVariable: "user_name", defaultValue: "signed out" });
    expect(ext).not.toHaveProperty("attribute");
    expect(extractionSchema.safeParse(ext).success).toBe(true);
  });

  it("writes attribute only for property", () => {
    expect(buildFormExtraction(metaRow({ attribute: "property", metaName: "og:site_name" }))).toMatchObject({
      type: "meta",
      key: "og:site_name",
      attribute: "property",
    });
    const [ext] = buildExtractions([metaRow({ attribute: "name" })]);
    expect(ext).not.toHaveProperty("attribute");
  });

  it("keeps capture.pattern as typed, removes an empty one, and never writes a jsonPath from the form", () => {
    const [kept] = buildExtractions([metaRow({ pattern: " (a b) ", jsonPath: "x" })]);
    expect(kept).toMatchObject({ capture: { pattern: " (a b) " } });
    expect(kept).not.toHaveProperty("jsonPath");
    const [cleared] = buildExtractions([metaRow({ pattern: "   ", defaultValue: "" })]);
    expect(cleared).not.toHaveProperty("capture");
    expect(cleared).not.toHaveProperty("defaultValue");
  });
});

describe("rowsFromExtractions and save round trip for meta", () => {
  it("opens a stored meta extraction as an editable Meta Tag row", () => {
    const stored: Extraction = {
      id: "m1",
      type: "meta",
      key: "og:site_name",
      attribute: "property",
      capture: { pattern: "(\\w+)" },
      targetVariable: "S",
    };
    const [row] = rowsFromExtractions([stored]);
    expect(row).toMatchObject({
      id: "m1",
      source: "meta",
      metaName: "og:site_name",
      attribute: "property",
      pattern: "(\\w+)",
    });
    expect(row.preserved).toBeUndefined();
    expect(editorSourceOf({ type: "meta", key: "k", targetVariable: "X" })).toBe("meta");
  });

  it("opening and saving with no changes keeps id, attribute, and capture", () => {
    const stored: Extraction[] = [
      {
        id: "m1",
        type: "meta",
        key: "og:site_name",
        attribute: "property",
        capture: { pattern: "(\\w+)", group: 1 },
        targetVariable: "S",
      },
      { id: "m2", type: "meta", key: "user-login", defaultValue: "signed out", targetVariable: "user_name" },
    ];
    expect(buildExtractions(rowsFromExtractions(stored))).toEqual(stored);
  });

  it("switching a stored property row to name removes attribute", () => {
    const stored: Extraction = { id: "m1", type: "meta", key: "og:x", attribute: "property", targetVariable: "S" };
    const [row] = rowsFromExtractions([stored]);
    const [saved] = buildExtractions([{ ...row, attribute: "name" }]);
    expect(saved).toEqual({ id: "m1", type: "meta", key: "og:x", targetVariable: "S" });
  });

  it("changing a cookie row to Meta Tag keeps only the id", () => {
    const stored: Extraction = {
      id: "c1",
      type: "cookie",
      key: "sess",
      jsonPath: "a",
      capture: { pattern: "(b)" },
      targetVariable: "S",
    };
    const [row] = rowsFromExtractions([stored]);
    const [saved] = buildExtractions([
      { ...row, source: "meta", type: "meta", jsonPath: undefined, pattern: undefined, metaName: "user-login" },
    ]);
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
