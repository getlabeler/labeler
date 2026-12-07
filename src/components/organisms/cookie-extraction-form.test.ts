import { describe, expect, it } from "bun:test";
import type { Extraction } from "../../schema";
import { cookieExtractionSchema, storageExtractionSchema } from "../../schema";
import type { ExtractionData } from "../molecules/ExtractionRow";
import {
  buildExtractions,
  buildFormExtraction,
  COOKIE_NAME_REQUIRED,
  extractionRowErrors,
  PATTERN_INVALID,
  rowsFromExtractions,
  STORAGE_KEY_REQUIRED,
} from "./configuration-form";

/** Stage 2 Cookie source and Pattern field (specs/06-user-interface/spec.md, Stage 2). */
const cookieRow = (patch: Partial<ExtractionData>): ExtractionData => ({
  source: "cookie",
  type: "cookie",
  cookieName: "session_role",
  targetVariable: "ROLE",
  ...patch,
});

const ACCOUNT_PATTERN = "^arn:aws[\\w-]*:[^:]*::(\\d{12}):";

describe("buildFormExtraction for cookie rows", () => {
  it("writes the standard stored form with a trimmed name and no source", () => {
    const [ext] = buildExtractions([cookieRow({ cookieName: "  session_role ", defaultValue: "guest" })]);
    expect(ext).toEqual({ type: "cookie", key: "session_role", targetVariable: "ROLE", defaultValue: "guest" });
    expect(ext).not.toHaveProperty("source");
    expect(cookieExtractionSchema.safeParse(ext).success).toBe(true);
  });

  it("writes a trimmed jsonPath and the pattern as typed", () => {
    const ext = buildFormExtraction(cookieRow({ cookieName: "console-userInfo", jsonPath: " arn ", pattern: " (a b) " }));
    expect(ext).toMatchObject({ type: "cookie", key: "console-userInfo", jsonPath: "arn", pattern: " (a b) " });
  });

  it("removes an empty or whitespace-only JSON Path, Pattern and Fallback Value", () => {
    const [ext] = buildExtractions([cookieRow({ jsonPath: "  ", pattern: "   ", defaultValue: "" })]);
    expect(ext).toEqual({ type: "cookie", key: "session_role", targetVariable: "ROLE" });
  });

  it("follows the row's source, even when a stale type says domain", () => {
    expect(buildFormExtraction(cookieRow({ type: "domain" }))).toMatchObject({ type: "cookie", key: "session_role" });
  });
});

describe("rowsFromExtractions for cookie extractions", () => {
  it("opens every accepted spelling as an editable Cookie row", () => {
    const rows = rowsFromExtractions([
      { type: "cookie", key: "a", targetVariable: "A" },
      { type: "COOKIE", key: "b", jsonPath: "x", pattern: "(y)", targetVariable: "B" },
      { source: "cookie", key: "c", targetVariable: "C" },
    ] as Extraction[]);
    expect(rows.map((r) => [r.source, r.cookieName, r.jsonPath, r.pattern, Boolean(r.preserved)])).toEqual([
      ["cookie", "a", undefined, undefined, false],
      ["cookie", "b", "x", "(y)", false],
      ["cookie", "c", undefined, undefined, false],
    ]);
  });

  it("round-trips a plain cookie extraction unchanged", () => {
    const stored = { type: "cookie", key: "account_mode", defaultValue: "standard", targetVariable: "MODE" } as Extraction;
    expect(buildExtractions(rowsFromExtractions([stored]))).toEqual([stored]);
  });

  it("round-trips a cookie with jsonPath and pattern and keeps the id", () => {
    const stored = {
      id: "e1",
      type: "cookie",
      key: "console-userInfo",
      jsonPath: "arn",
      pattern: ACCOUNT_PATTERN,
      defaultValue: "unknown",
      targetVariable: "ACCOUNT_ID",
    } as Extraction;
    expect(buildExtractions(rowsFromExtractions([stored]))).toEqual([stored]);
  });

  it("changes a legacy source to type and keeps everything else", () => {
    const stored = { id: "e2", source: "cookie", key: "k", pattern: "(\\d+)", targetVariable: "N" } as Extraction;
    expect(buildExtractions(rowsFromExtractions([stored]))).toEqual([
      { id: "e2", type: "cookie", key: "k", pattern: "(\\d+)", targetVariable: "N" },
    ]);
  });

  it("writes type in lower case for a mixed-case stored type", () => {
    const stored = { id: "e3", type: "Cookie", key: "k", targetVariable: "N" } as Extraction;
    expect(buildExtractions(rowsFromExtractions([stored]))).toEqual([{ id: "e3", type: "cookie", key: "k", targetVariable: "N" }]);
  });

  it("removes a stored jsonPath and pattern when the user clears the fields", () => {
    const [row] = rowsFromExtractions([
      { id: "e4", type: "cookie", key: "k", jsonPath: "a", pattern: "(b)", defaultValue: "d", targetVariable: "T" } as Extraction,
    ]);
    expect(buildExtractions([{ ...row, jsonPath: "", pattern: " ", defaultValue: "" }])).toEqual([
      { id: "e4", type: "cookie", key: "k", targetVariable: "T" },
    ]);
  });

  it("keeps only the id when the source changes from cookie to path", () => {
    const [row] = rowsFromExtractions([
      { id: "e5", type: "cookie", key: "k", jsonPath: "a", pattern: "(b)", targetVariable: "T" } as Extraction,
    ]);
    expect(buildExtractions([{ ...row, source: "path", type: "path" }])).toEqual([{ id: "e5", type: "path", targetVariable: "T" }]);
  });

  it("keeps only the id when the source changes from a URL row to cookie", () => {
    const [row] = rowsFromExtractions([
      { id: "e6", type: "query_parameter", paramKey: "env", pattern: "x", targetVariable: "T" } as Extraction,
    ]);
    expect(buildExtractions([{ ...row, source: "cookie", type: "cookie", cookieName: "env" }])).toEqual([
      { id: "e6", type: "cookie", key: "env", targetVariable: "T" },
    ]);
  });
});

describe("Pattern on storage rows", () => {
  const storageRow = (patch: Partial<ExtractionData>): ExtractionData => ({
    source: "sessionStorage",
    type: "sessionStorage",
    storageKey: "active_role",
    targetVariable: "ROLE",
    ...patch,
  });

  it("writes the pattern as typed and removes a whitespace-only pattern", () => {
    const [withPattern, cleared] = buildExtractions([storageRow({ pattern: "^role-(\\w+)$" }), storageRow({ pattern: "  " })]);
    expect(withPattern).toEqual({ type: "sessionStorage", key: "active_role", pattern: "^role-(\\w+)$", targetVariable: "ROLE" });
    expect(storageExtractionSchema.safeParse(withPattern).success).toBe(true);
    expect(cleared).toEqual({ type: "sessionStorage", key: "active_role", targetVariable: "ROLE" });
  });

  it("opens a stored pattern in the Pattern field and lets the user change it", () => {
    const [row] = rowsFromExtractions([
      { id: "s1", type: "localStorage", key: "k", pattern: "old", targetVariable: "T" } as Extraction,
    ]);
    expect(row.pattern).toBe("old");
    expect(buildExtractions([{ ...row, pattern: "(new)" }])).toEqual([
      { id: "s1", type: "localStorage", key: "k", pattern: "(new)", targetVariable: "T" },
    ]);
  });
});

describe("extractionRowErrors for cookie and pattern fields", () => {
  it("blocks an empty or whitespace-only Cookie Name", () => {
    expect(extractionRowErrors([cookieRow({ cookieName: "" }), cookieRow({}), cookieRow({ cookieName: "  " })])).toEqual({
      0: COOKIE_NAME_REQUIRED,
      2: COOKIE_NAME_REQUIRED,
    });
    expect(COOKIE_NAME_REQUIRED).toBe("Cookie name is required.");
  });

  it("blocks a pattern that the shared regex compiler rejects, on cookie and storage rows", () => {
    expect(
      extractionRowErrors([
        cookieRow({ pattern: "([" }),
        cookieRow({ pattern: "(?=lookahead)" }),
        cookieRow({ pattern: ACCOUNT_PATTERN }),
        { source: "localStorage", storageKey: "k", pattern: "(", targetVariable: "T" },
        cookieRow({ pattern: "   " }),
      ])
    ).toEqual({ 0: PATTERN_INVALID, 1: PATTERN_INVALID, 3: PATTERN_INVALID });
    expect(PATTERN_INVALID).toBe("Pattern is not a valid regular expression.");
  });

  it("shows the key error when the key is empty and the pattern is invalid", () => {
    expect(
      extractionRowErrors([
        cookieRow({ cookieName: "", pattern: "([" }),
        { source: "localStorage", storageKey: " ", pattern: "([", targetVariable: "T" },
      ])
    ).toEqual({ 0: COOKIE_NAME_REQUIRED, 1: STORAGE_KEY_REQUIRED });
  });
});
