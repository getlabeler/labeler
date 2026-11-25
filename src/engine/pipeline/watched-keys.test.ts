import { describe, expect, it } from "bun:test";
import type { Configuration } from "../../schema/configuration";
import type { Label } from "../../schema/labeler-rules";
import { hasNoKeys, referencedKeys, watchedKeys } from "./watched-keys";

const ctx = { hostname: "app.example.com", pathname: "/", search: "", href: "https://app.example.com/" };
const sorted = (s: Set<string>) => [...s].sort();

function config(partial: Partial<Configuration>): Configuration {
  return {
    id: "c",
    name: "C",
    isActive: true,
    triggers: [{ type: "domain", pattern: "app.example.com", matchType: "exact" }],
    extractions: [],
    transformations: [],
    actions: [],
    ...partial,
  } as Configuration;
}

describe("referencedKeys", () => {
  it("collects extraction keys by type and legacy source, case-insensitive", () => {
    const keys = referencedKeys(
      config({
        extractions: [
          { type: "localStorage", key: "ws", targetVariable: "A" },
          { type: "LocalStorage", key: "ws2", targetVariable: "B" },
          { source: "sessionStorage", key: "role", targetVariable: "C" },
          { type: "cookie", key: "acc", targetVariable: "D" },
          { type: "query_parameter", paramKey: "q", targetVariable: "E" },
          { type: "localStorage", key: "", targetVariable: "F" },
        ] as unknown as Configuration["extractions"],
      })
    );
    expect(sorted(keys.localStorage)).toEqual(["ws", "ws2"]);
    expect(sorted(keys.sessionStorage)).toEqual(["role"]);
    expect(sorted(keys.cookie)).toEqual(["acc"]);
  });

  it("collects legacy accessor content, template tokens and rule keys", () => {
    const label = {
      id: "l",
      name: "L",
      rules: [
        { dataSource: "cookie", accessor: "env", operator: "=", value: "prod" },
        { dataSource: "hostname", accessor: "", operator: "=", value: "x" },
      ],
      uiLabels: {
        banners: [
          { type: "top_banner", color: "r", opacity: 1, content: { type: "template", template: "{{cookie.x}} {{localStorage.y}} {{$VAR}} {{hostname}}" } },
          { type: "top_banner", color: "r", opacity: 1, content: { type: "accessor", path: "sessionStorage.s.t" } },
        ],
      },
    } as unknown as Label;
    const keys = referencedKeys(label);
    expect(sorted(keys.cookie)).toEqual(["env", "x"]);
    expect(sorted(keys.localStorage)).toEqual(["y"]);
    expect(sorted(keys.sessionStorage)).toEqual(["s.t"]);
  });
});

describe("watchedKeys", () => {
  it("watches the winner's keys only", () => {
    const winner = config({ extractions: [{ type: "localStorage", key: "ws", targetVariable: "W" }] as Configuration["extractions"] });
    const later = config({ id: "later", extractions: [{ type: "cookie", key: "c", targetVariable: "C" }] as Configuration["extractions"] });
    const keys = watchedKeys([winner, later], ctx);
    expect(sorted(keys.localStorage)).toEqual(["ws"]);
    expect(keys.cookie.size).toBe(0);
  });

  it("is empty when nothing matches and no legacy rule reads storage", () => {
    const other = config({
      triggers: [{ type: "domain", pattern: "other.com", matchType: "exact" }],
      extractions: [{ type: "localStorage", key: "ws", targetVariable: "W" }] as Configuration["extractions"],
    });
    expect(hasNoKeys(watchedKeys([other], ctx))).toBe(true);
  });

  it("watches legacy rule keys of enabled configurations even when they do not match", () => {
    const legacy = {
      id: "l",
      name: "L",
      rules: [{ dataSource: "localStorage", accessor: "flag", operator: "=", value: "on" }],
      uiLabels: { banners: [] },
    } as unknown as Label;
    const disabled = { ...legacy, id: "d", isActive: false, rules: [{ dataSource: "cookie", accessor: "off", operator: "=", value: "1" }] } as unknown as Label;
    const keys = watchedKeys([legacy, disabled], ctx);
    expect(sorted(keys.localStorage)).toEqual(["flag"]);
    expect(keys.cookie.size).toBe(0);
  });
});
