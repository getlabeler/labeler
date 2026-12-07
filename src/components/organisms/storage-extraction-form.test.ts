import { describe, expect, it } from "bun:test";
import type { Extraction } from "../../schema";
import { storageExtractionSchema } from "../../schema";
import type { ExtractionData } from "../molecules/ExtractionRow";
import { buildExtractions, buildFormExtraction, extractionRowErrors, rowsFromExtractions, STORAGE_KEY_REQUIRED } from "./configuration-form";

/** Stage 2 storage sources (specs/06-user-interface/spec.md, tickets 04 and 05). */
const storageRow = (patch: Partial<ExtractionData>): ExtractionData => ({
  source: "localStorage",
  type: "localStorage",
  storageKey: "active_workspace",
  targetVariable: "WS",
  ...patch,
});

describe("buildFormExtraction for storage rows", () => {
  it("writes the standard stored form, trimmed, with no empty optional fields", () => {
    const built = buildExtractions([storageRow({ storageKey: "  active_workspace ", defaultValue: "none" })]);
    expect(built).toEqual([{ type: "localStorage", key: "active_workspace", targetVariable: "WS", defaultValue: "none" }]);
    expect(storageExtractionSchema.safeParse(built[0]).success).toBe(true);
  });

  it("writes no defaultValue and no jsonPath when those fields are empty", () => {
    const [ext] = buildExtractions([storageRow({ source: "sessionStorage", storageKey: "active_role", targetVariable: "ROLE", jsonPath: "  " })]);
    expect(ext).toEqual({ type: "sessionStorage", key: "active_role", targetVariable: "ROLE" });
    expect(ext).not.toHaveProperty("source");
  });

  it("follows the row's source, even when a stale type says domain", () => {
    expect(buildFormExtraction(storageRow({ type: "domain", storageKey: "k" }))).toMatchObject({ type: "localStorage", key: "k" });
  });

  it("writes a trimmed jsonPath", () => {
    expect(buildFormExtraction(storageRow({ jsonPath: " user.roles[0] " }))).toMatchObject({ jsonPath: "user.roles[0]" });
  });
});

describe("rowsFromExtractions for storage extractions", () => {
  it("opens every accepted spelling as an editable row", () => {
    const rows = rowsFromExtractions([
      { type: "localStorage", key: "a", targetVariable: "A" },
      { type: "LocalStorage", key: "b", targetVariable: "B" },
      { source: "sessionStorage", key: "c", jsonPath: "x.y", targetVariable: "C" },
    ] as Extraction[]);
    expect(rows.map((r) => [r.source, r.storageKey, r.jsonPath, Boolean(r.preserved)])).toEqual([
      ["localStorage", "a", undefined, false],
      ["localStorage", "b", undefined, false],
      ["sessionStorage", "c", "x.y", false],
    ]);
  });

  it("round-trips a legacy row: keeps id, jsonPath and pattern, changes source to type", () => {
    const stored = {
      source: "localStorage",
      key: "user_session",
      jsonPath: "user.organization.tier",
      pattern: "^(\\w+)",
      targetVariable: "TIER",
      id: "e1",
    } as Extraction;
    expect(buildExtractions(rowsFromExtractions([stored]))).toEqual([
      { type: "localStorage", key: "user_session", jsonPath: "user.organization.tier", pattern: "^(\\w+)", targetVariable: "TIER", id: "e1" },
    ]);
  });

  it("removes a stored jsonPath when the user clears the field", () => {
    const [row] = rowsFromExtractions([{ type: "localStorage", key: "s", jsonPath: "a.b", targetVariable: "T", id: "e1" } as Extraction]);
    expect(buildExtractions([{ ...row, jsonPath: "" }])).toEqual([{ type: "localStorage", key: "s", targetVariable: "T", id: "e1" }]);
  });

  it("keeps only the id when the source changes from storage to path", () => {
    const [row] = rowsFromExtractions([
      { type: "localStorage", key: "user_session", jsonPath: "a", pattern: "b", targetVariable: "TIER", id: "e1" } as Extraction,
    ]);
    expect(buildExtractions([{ ...row, source: "path", type: "path" }])).toEqual([{ type: "path", targetVariable: "TIER", id: "e1" }]);
  });

  it("keeps only the id when the source changes from domain to storage", () => {
    const [row] = rowsFromExtractions([{ type: "domain", sourceVariable: "TLD", targetVariable: "T", id: "e2" } as Extraction]);
    expect(buildExtractions([{ ...row, source: "sessionStorage", type: "sessionStorage", storageKey: "k" }])).toEqual([
      { type: "sessionStorage", key: "k", targetVariable: "T", id: "e2" },
    ]);
  });

  it("keeps a URL regex capture read-only", () => {
    const capture = { type: "url", key: "href", pattern: "/t/(\\w+)", targetVariable: "T" } as Extraction;
    const [row] = rowsFromExtractions([capture]);
    expect(row.preserved).toBe(capture);
  });
});

describe("extractionRowErrors", () => {
  it("blocks an empty or whitespace-only Storage Key", () => {
    expect(extractionRowErrors([storageRow({ storageKey: "" }), storageRow({}), storageRow({ source: "sessionStorage", storageKey: "  " })])).toEqual({
      0: STORAGE_KEY_REQUIRED,
      2: STORAGE_KEY_REQUIRED,
    });
    expect(STORAGE_KEY_REQUIRED).toBe("Storage key is required.");
  });

  it("ignores other sources and read-only rows", () => {
    expect(extractionRowErrors([{ source: "path", targetVariable: "P" }, { source: "domain", targetVariable: "X", preserved: {} as Extraction }])).toEqual({});
  });
});
