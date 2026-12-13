import { describe, expect, test } from "bun:test";
import { fillPreviewText } from "./preview-text";

describe("fillPreviewText (tab-context spec rule 10)", () => {
  const vars = { ROLE: "admin", EMPTY: "", DEBUG: undefined };

  test("fills {{$NAME}} with the value when the Tab Context is ready", () => {
    expect(fillPreviewText("Signed in as {{$ROLE}} on staging", "ready", vars)).toBe("Signed in as admin on staging");
  });

  test("supports spaces inside {{ $ROLE }} and leaves bare {{ROLE}} literal", () => {
    expect(fillPreviewText("{{ROLE}} / {{ $ROLE }}", "ready", vars)).toBe("{{ROLE}} / admin");
  });

  test("fills an empty value with an empty string", () => {
    expect(fillPreviewText("[{{$EMPTY}}]", "ready", vars)).toBe("[]");
  });

  test("keeps the token for a missing variable", () => {
    expect(fillPreviewText("Debug {{$DEBUG}}", "ready", vars)).toBe("Debug {{$DEBUG}}");
  });

  test("keeps tokens that are not declared variables", () => {
    expect(fillPreviewText("{{hostname}} {{$OTHER}} {{env}}", "ready", vars)).toBe("{{hostname}} {{$OTHER}} {{env}}");
  });

  test("shows the text as typed when the Tab Context is not ready", () => {
    for (const state of ["loading", "no-match", "unavailable", undefined] as const) {
      expect(fillPreviewText("{{$ROLE}}", state, vars)).toBe("{{$ROLE}}");
    }
  });

  test("does not treat a value as a new token", () => {
    expect(fillPreviewText("{{$ROLE}}", "ready", { ROLE: "{{$ROLE}}x" })).toBe("{{$ROLE}}x");
  });
});
