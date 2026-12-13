import { describe, expect, it } from "bun:test";
import { extractionSchema, type Extraction } from "../../schema";
import type { ExtractionData } from "../molecules/ExtractionRow";
import {
  buildExtractions,
  buildFormExtraction,
  extractionRowErrors,
  rowsFromExtractions,
  STORAGE_KEY_REQUIRED,
} from "./configuration-form";

/** Stage 2 storage sources (specs/06-user-interface/spec.md). */
const storageRow = (patch: Partial<ExtractionData>): ExtractionData => ({
  source: "local-storage",
  type: "local-storage",
  storageKey: "active_workspace",
  targetVariable: "WS",
  ...patch,
});

describe("buildFormExtraction for storage rows", () => {
  it("writes the canonical v1 stored form, trimmed, with no empty optional fields", () => {
    const built = buildExtractions([storageRow({ storageKey: "  active_workspace ", defaultValue: "none" })]);
    expect(built).toEqual([
      { type: "local-storage", key: "active_workspace", targetVariable: "WS", defaultValue: "none" },
    ]);
    expect(extractionSchema.safeParse(built[0]).success).toBe(true);
  });

  it("writes no defaultValue and no jsonPath when those fields are empty", () => {
    const [ext] = buildExtractions([
      storageRow({ source: "session-storage", storageKey: "active_role", targetVariable: "ROLE", jsonPath: "  " }),
    ]);
    expect(ext).toEqual({ type: "session-storage", key: "active_role", targetVariable: "ROLE" });
  });

  it("follows the row's source, even when a stale type says domain", () => {
    expect(buildFormExtraction(storageRow({ type: "domain", storageKey: "k" }))).toMatchObject({
      type: "local-storage",
      key: "k",
    });
  });

  it("writes a trimmed jsonPath", () => {
    expect(buildFormExtraction(storageRow({ jsonPath: " user.roles[0] " }))).toMatchObject({
      jsonPath: "user.roles[0]",
    });
  });
});

describe("rowsFromExtractions for storage extractions", () => {
  it("opens local-storage and session-storage extractions as editable rows", () => {
    const rows = rowsFromExtractions([
      { id: "s1", type: "local-storage", key: "a", targetVariable: "A" },
      { id: "s2", type: "session-storage", key: "c", jsonPath: "x.y", targetVariable: "C" },
    ]);
    expect(rows.map((r) => [r.source, r.storageKey, r.jsonPath, Boolean(r.preserved)])).toEqual([
      ["local-storage", "a", undefined, false],
      ["session-storage", "c", "x.y", false],
    ]);
  });

  it("round-trips a storage row keeping id, jsonPath, and capture (including capture.group)", () => {
    const stored: Extraction = {
      id: "e1",
      type: "local-storage",
      key: "user_session",
      jsonPath: "user.organization.tier",
      capture: { pattern: "^(\\w+)", group: 1 },
      targetVariable: "TIER",
    };
    expect(buildExtractions(rowsFromExtractions([stored]))).toEqual([stored]);
  });

  it("removes a stored jsonPath when the user clears the field", () => {
    const [row] = rowsFromExtractions([
      { id: "e1", type: "local-storage", key: "s", jsonPath: "a.b", targetVariable: "T" },
    ]);
    expect(buildExtractions([{ ...row, jsonPath: "" }])).toEqual([
      { id: "e1", type: "local-storage", key: "s", targetVariable: "T" },
    ]);
  });

  it("keeps only the id when the source changes from storage to path", () => {
    const [row] = rowsFromExtractions([
      {
        id: "e1",
        type: "local-storage",
        key: "user_session",
        jsonPath: "a",
        capture: { pattern: "b" },
        targetVariable: "TIER",
      },
    ]);
    expect(buildExtractions([{ ...row, source: "path", type: "url" }])).toEqual([
      { id: "e1", type: "url", part: "pathname", targetVariable: "TIER" },
    ]);
  });

  it("keeps only the id when the source changes from domain to storage", () => {
    const [row] = rowsFromExtractions([{ id: "e2", type: "domain", part: "tld", targetVariable: "T" }]);
    expect(
      buildExtractions([{ ...row, source: "session-storage", type: "session-storage", storageKey: "k" }])
    ).toEqual([{ id: "e2", type: "session-storage", key: "k", targetVariable: "T" }]);
  });

  it("keeps a URL regex capture read-only", () => {
    const capture: Extraction = {
      type: "url",
      part: "href",
      capture: { pattern: "/t/(\\w+)" },
      targetVariable: "T",
    };
    const [row] = rowsFromExtractions([capture]);
    expect(row.preserved).toBe(capture);
  });
});

describe("extractionRowErrors", () => {
  it("blocks an empty or whitespace-only Storage Key", () => {
    expect(
      extractionRowErrors([
        storageRow({ storageKey: "" }),
        storageRow({}),
        storageRow({ source: "session-storage", storageKey: "  " }),
      ])
    ).toEqual({
      0: STORAGE_KEY_REQUIRED,
      2: STORAGE_KEY_REQUIRED,
    });
    expect(STORAGE_KEY_REQUIRED).toBe("Storage key is required.");
  });

  it("ignores other sources and read-only rows", () => {
    expect(
      extractionRowErrors([
        { source: "path", targetVariable: "P" },
        { source: "domain", targetVariable: "X", preserved: { type: "url", part: "href", targetVariable: "X" } },
      ])
    ).toEqual({});
  });
});
