import { describe, expect, it } from "bun:test";
import { isExtensionContextInvalidated } from "./context-invalidation";

describe("isExtensionContextInvalidated", () => {
  it("returns true when error message contains 'Extension context invalidated'", () => {
    const err = new Error("Extension context invalidated.");
    expect(isExtensionContextInvalidated(err)).toBe(true);
  });

  it("returns true when error string contains 'Extension context invalidated'", () => {
    expect(isExtensionContextInvalidated("Error: Extension context invalidated.")).toBe(true);
  });

  it("returns false for unrelated errors", () => {
    expect(isExtensionContextInvalidated(new Error("Network error"))).toBe(false);
    expect(isExtensionContextInvalidated(null)).toBe(false);
    expect(isExtensionContextInvalidated(undefined)).toBe(false);
  });

  it("returns true when chrome.runtime exists but runtime.id is undefined", () => {
    const origChrome = (globalThis as unknown as { chrome?: unknown }).chrome;
    try {
      (globalThis as unknown as { chrome: unknown }).chrome = {
        runtime: { id: undefined },
      };
      expect(isExtensionContextInvalidated()).toBe(true);
    } finally {
      if (origChrome === undefined) {
        delete (globalThis as unknown as { chrome?: unknown }).chrome;
      } else {
        (globalThis as unknown as { chrome: unknown }).chrome = origChrome;
      }
    }
  });

  it("returns false when chrome.runtime.id is present", () => {
    const origChrome = (globalThis as unknown as { chrome?: unknown }).chrome;
    try {
      (globalThis as unknown as { chrome: unknown }).chrome = {
        runtime: { id: "test-extension-id" },
      };
      expect(isExtensionContextInvalidated()).toBe(false);
    } finally {
      if (origChrome === undefined) {
        delete (globalThis as unknown as { chrome?: unknown }).chrome;
      } else {
        (globalThis as unknown as { chrome: unknown }).chrome = origChrome;
      }
    }
  });
});
