import { describe, expect, test } from "bun:test";
import { previewTransformations } from "./preview";
import { resolveVariables } from "./variable-resolution";
import { urlContextFromUrl } from "./pipeline-evaluator";
import { configurationSchema, type Extraction, type Transformation } from "../../schema/configuration";
import type { PageEvaluationContext } from "../context/page-context";

const extractions = [
  { type: "domain", sourceVariable: "SUBDOMAIN_1", targetVariable: "SUB" },
  { type: "query_parameter", paramKey: "token", targetVariable: "$TOKEN" },
  { type: "cookie", key: "session", targetVariable: "SESSION" },
] as Extraction[];

const steps: Transformation[] = [
  { id: "a", operation: "to-upper", sourceVariable: "SUB", targetVariable: "ENV" },
  { id: "b", operation: "base64-decode", sourceVariable: "TOKEN", targetVariable: "CLAIMS" },
  { id: "c", operation: "trim", sourceVariable: "SESSION" },
  { id: "d", operation: "replace-all", sourceVariable: "ENV", targetVariable: "BLANK", search: "QA" },
];

describe("previewTransformations (live debugger, URL values)", () => {
  test("reports defined, empty and cleared states with reasons", () => {
    const r = previewTransformations(extractions, steps, "https://qa.example.com/?token=%25%25");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const byId = Object.fromEntries(r.steps.map((s) => [s.id, s]));
    expect(byId.a).toMatchObject({ target: "ENV", value: "QA" });
    expect(byId.b).toMatchObject({ target: "CLAIMS", value: undefined });
    expect(byId.b.reason).toContain("Invalid Base64");
    expect(byId.c).toMatchObject({ target: "SESSION", value: undefined, reason: "Input variable undefined" });
    expect(byId.d).toMatchObject({ target: "BLANK", value: "" });
    expect(byId.d.reason).toBeUndefined();
  });

  test("cookie and storage extractions are never read; they are undefined with a reason", () => {
    const r = previewTransformations(extractions, [], "https://qa.example.com/");
    if (!r.ok) throw new Error(r.error);
    expect(r.inputs.find((i) => i.name === "SESSION")).toEqual({
      name: "SESSION",
      value: undefined,
      reason: "Not available in preview (cookie)",
    });
    expect(r.inputs.find((i) => i.name === "TOKEN")).toEqual({ name: "TOKEN", value: undefined });
  });

  test("meta extractions are never read in the preview", () => {
    const r = previewTransformations(
      [{ type: "meta", key: "user-login", defaultValue: "signed out", targetVariable: "U" }],
      [],
      "https://github.com/"
    );
    if (!r.ok) throw new Error(r.error);
    expect(r.inputs).toEqual([{ name: "U", value: undefined, reason: "Not available in preview (meta)" }]);
  });

  test("storage extractions show their type in the reason", () => {
    const r = previewTransformations(
      [
        { type: "localStorage", key: "ws", targetVariable: "WS" },
        { source: "sessionStorage", key: "role", targetVariable: "ROLE" },
      ],
      [],
      "https://qa.example.com/"
    );
    if (!r.ok) throw new Error(r.error);
    expect(r.inputs).toEqual([
      { name: "WS", value: undefined, reason: "Not available in preview (localstorage)" },
      { name: "ROLE", value: undefined, reason: "Not available in preview (sessionstorage)" },
    ]);
  });

  test("works on IP hosts and hosts with ports; missing values stay undefined", () => {
    for (const url of ["http://10.0.0.5:3000/?token=cHJvZA", "http://10.0.0.5/?token=cHJvZA", "https://qa.example.com:8443/?token=cHJvZA"]) {
      const r = previewTransformations(extractions, steps, url);
      if (!r.ok) throw new Error(r.error);
      expect(r.steps.find((s) => s.id === "b")?.value).toBe("prod");
    }
    const ip = previewTransformations(extractions, steps, "http://10.0.0.5:3000/");
    if (!ip.ok) throw new Error(ip.error);
    expect(ip.inputs.find((i) => i.name === "SUB")?.value).toBeUndefined();
    expect(ip.steps.find((s) => s.id === "a")).toMatchObject({ value: undefined, reason: "Input variable undefined" });
  });

  test("matches the real pipeline for URL-based values", () => {
    const urlSteps = steps.filter((s) => s.id !== "c");
    const config = configurationSchema.parse({
      id: "p",
      name: "P",
      triggers: [{ type: "domain", pattern: "*" }],
      extractions: extractions.slice(0, 2),
      transformations: urlSteps,
    });
    const url = "https://qa.example.com:8443/?token=cHJvZA";
    const real = resolveVariables(config, urlContextFromUrl(url) as PageEvaluationContext);
    const r = previewTransformations(extractions.slice(0, 2), urlSteps, url);
    if (!r.ok) throw new Error(r.error);
    for (const s of r.steps) expect(s.value).toBe(real[s.target]);
  });

  test("extractions run in declared order: a later extraction of the same name wins, listed once", () => {
    const sameName = [
      { type: "cookie", key: "env", targetVariable: "ENV" },
      { type: "query_parameter", paramKey: "env", targetVariable: "ENV" },
    ] as Extraction[];
    const r = previewTransformations(sameName, [{ id: "u", operation: "to-upper", sourceVariable: "ENV" }], "https://a.example.com/?env=dev");
    if (!r.ok) throw new Error(r.error);
    expect(r.inputs).toEqual([{ name: "ENV", value: "dev" }]);
    expect(r.steps[0].value).toBe("DEV");
    const reversed = previewTransformations([...sameName].reverse(), [], "https://a.example.com/?env=dev");
    if (!reversed.ok) throw new Error(reversed.error);
    expect(reversed.inputs).toEqual([{ name: "ENV", value: undefined, reason: "Not available in preview (cookie)" }]);
  });

  test("missing vs empty on IP hosts with ports, and HOSTNAME on an IP host", () => {
    const exts = [
      { type: "query_parameter", paramKey: "token", targetVariable: "TOKEN" },
      { type: "domain", sourceVariable: "HOSTNAME", targetVariable: "HOST" },
    ] as Extraction[];
    const trim: Transformation[] = [{ id: "t", operation: "trim", sourceVariable: "TOKEN" }];
    const missing = previewTransformations(exts, trim, "http://10.0.0.5:3000/");
    if (!missing.ok) throw new Error(missing.error);
    expect(missing.inputs.find((i) => i.name === "TOKEN")).toEqual({ name: "TOKEN", value: undefined });
    expect(missing.steps[0]).toMatchObject({ value: undefined, reason: "Input variable undefined" });
    expect(missing.inputs.find((i) => i.name === "HOST")?.value).toBe("10.0.0.5");
    const empty = previewTransformations(exts, trim, "http://10.0.0.5:3000/?token=");
    if (!empty.ok) throw new Error(empty.error);
    expect(empty.steps[0].value).toBe("");
    expect(empty.steps[0].reason).toBeUndefined();
  });

  test("a URL that is not http or https gives a clear error, never a throw", () => {
    for (const url of ["", "   ", "chrome://extensions", "not a url", null, undefined]) {
      const r = previewTransformations(extractions, steps, url);
      expect(r.ok).toBe(false);
    }
  });

  test("an unknown operation is reported as skipped and changes nothing", () => {
    const r = previewTransformations(extractions, [{ id: "z", operation: "future-op", sourceVariable: "SUB" } as never], "https://qa.example.com/");
    if (!r.ok) throw new Error(r.error);
    expect(r.steps[0]).toMatchObject({ skipped: true, value: "qa", reason: "Operation not supported" });
  });
});
