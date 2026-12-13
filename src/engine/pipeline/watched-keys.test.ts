import { describe, expect, it } from "bun:test";
import type { Configuration } from "../../schema/configuration";
import { hasNoKeys, referencedKeys, watchedKeys } from "./watched-keys";

const ctx = { hostname: "app.example.com", pathname: "/", search: "", href: "https://app.example.com/" };
const sorted = (s: Set<string>) => [...s].sort();

function config(partial: Partial<Configuration>): Configuration {
  return {
    id: "c",
    name: "C",
    enabled: true,
    triggers: [{ type: "host", pattern: "app.example.com" }],
    extractions: [],
    transformations: [],
    actions: [],
    ...partial,
  };
}

describe("referencedKeys", () => {
  it("collects canonical kebab-case cookie, storage, and meta extraction keys", () => {
    const keys = referencedKeys(
      config({
        extractions: [
          { type: "local-storage", key: "ws", targetVariable: "A" },
          { type: "local-storage", key: "ws2", targetVariable: "B" },
          { type: "session-storage", key: "role", targetVariable: "C" },
          { type: "cookie", key: "acc", targetVariable: "D" },
          { type: "meta", key: "user-login", targetVariable: "E" },
          { type: "meta", key: "og:site_name", attribute: "property", targetVariable: "F" },
          { type: "query", key: "q", targetVariable: "G" },
        ],
      })
    );
    expect(sorted(keys.localStorage)).toEqual(["ws", "ws2"]);
    expect(sorted(keys.sessionStorage)).toEqual(["role"]);
    expect(sorted(keys.cookie)).toEqual(["acc"]);
    expect(sorted(keys.metaName)).toEqual(["user-login"]);
    expect(sorted(keys.metaProperty)).toEqual(["og:site_name"]);
  });
});

describe("watchedKeys", () => {
  it("watches the winner's keys only", () => {
    const winner = config({ extractions: [{ type: "local-storage", key: "ws", targetVariable: "W" }] });
    const later = config({ id: "later", extractions: [{ type: "cookie", key: "c", targetVariable: "C" }] });
    const keys = watchedKeys([winner, later], ctx);
    expect(sorted(keys.localStorage)).toEqual(["ws"]);
    expect(keys.cookie.size).toBe(0);
  });

  it("is empty when nothing matches", () => {
    const other = config({
      triggers: [{ type: "host", pattern: "other.com" }],
      extractions: [{ type: "local-storage", key: "ws", targetVariable: "W" }],
    });
    expect(hasNoKeys(watchedKeys([other], ctx))).toBe(true);
  });

  it("is empty when matching config is disabled", () => {
    const disabled = config({
      enabled: false,
      extractions: [{ type: "cookie", key: "env", targetVariable: "E" }],
    });
    expect(hasNoKeys(watchedKeys([disabled], ctx))).toBe(true);
  });
});
