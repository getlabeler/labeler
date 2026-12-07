import { describe, expect, it } from "bun:test";
import type { Action, Configuration, Extraction } from "../../schema";
import type { ExtractionData } from "../molecules/ExtractionRow";
import {
  buildExtractions,
  buildFormExtraction,
  checkNameAndTarget,
  configurationUpdate,
  declaredVariableNames,
  extractionVariableNames,
  hostnameForNewForm,
  newConfiguration,
  rowsFromExtractions,
  storedPredicateProblem,
  storedVariableName,
  targetFieldsOf,
  type ConfigurationFormResult,
} from "./configuration-form";

const row = (patch: Partial<ExtractionData>): ExtractionData => ({ source: "domain", targetVariable: "X", ...patch });

describe("storedVariableName", () => {
  it("trims and removes one leading $", () => {
    expect(storedVariableName("  $ENV ")).toBe("ENV");
    expect(storedVariableName("ENV")).toBe("ENV");
  });
});

describe("buildFormExtraction", () => {
  it("builds a domain extraction with the normalised source variable", () => {
    expect(buildFormExtraction(row({ sourceVariable: "TLD", targetVariable: "$SITE" }))).toEqual({
      type: "domain",
      sourceVariable: "TLD",
      targetVariable: "SITE",
      defaultValue: undefined,
    });
  });

  it("defaults the domain source to HOSTNAME and the subdomain index to 1", () => {
    expect(buildFormExtraction(row({}))).toMatchObject({ sourceVariable: "HOSTNAME" });
    expect(buildFormExtraction(row({ sourceVariable: "SUBDOMAIN_N" }))).toMatchObject({ subdomainIndex: 1 });
    expect(buildFormExtraction(row({ sourceVariable: "TLD" }))).not.toHaveProperty("subdomainIndex");
  });

  it("builds path, query and hash extractions", () => {
    expect(buildFormExtraction(row({ source: "path", defaultValue: "d" }))).toEqual({
      type: "path",
      targetVariable: "X",
      defaultValue: "d",
    });
    expect(buildFormExtraction(row({ source: "query", queryKey: "env" }))).toMatchObject({
      type: "query_parameter",
      paramKey: "env",
    });
    expect(buildFormExtraction(row({ source: "query" }))).toMatchObject({ paramKey: "param" });
    expect(buildFormExtraction(row({ source: "hash" }))).toMatchObject({ type: "url", key: "hash" });
  });
});

describe("buildExtractions and rowsFromExtractions", () => {
  it("drops editable rows without a target variable and keeps preserved rows unchanged", () => {
    const capture = { type: "url", key: "href", pattern: "/t/(\\w+)", targetVariable: "TENANT" } as Extraction;
    const rows: ExtractionData[] = [
      row({ targetVariable: "  " }),
      row({ targetVariable: "", preserved: capture }),
      row({ source: "path", targetVariable: "P" }),
    ];
    const built = buildExtractions(rows);
    expect(built).toHaveLength(2);
    expect(built[0]).toBe(capture);
    expect(built[1]).toMatchObject({ type: "path", targetVariable: "P" });
  });

  it("round-trips editable extractions and keeps stored-only fields", () => {
    const stored: Extraction[] = [
      { id: "e1", type: "query_parameter", paramKey: "env", targetVariable: "ENV", defaultValue: "dev" },
      { id: "e2", type: "path", targetVariable: "P" },
    ];
    const rows = rowsFromExtractions(stored);
    expect(rows[0]).toMatchObject({ id: "e1", source: "query", queryKey: "env", targetVariable: "ENV" });
    expect(buildExtractions(rows)).toEqual(stored);
  });

  it("makes read-only rows for extractions the editor cannot edit", () => {
    const capture = { type: "url", key: "href", pattern: "/t/(\\w+)", targetVariable: "$TENANT" } as Extraction;
    const [r] = rowsFromExtractions([capture], 42);
    expect(r).toEqual({ id: "ext-0-42", source: "domain", type: "url", targetVariable: "TENANT", preserved: capture });
  });
});

describe("variable names", () => {
  it("lists extraction targets without $ and adds step outputs once", () => {
    const vars = extractionVariableNames([row({ targetVariable: "$A" }), row({ targetVariable: " " })]);
    expect(vars).toEqual(["A"]);
    expect(
      declaredVariableNames(vars, [
        { id: "s1", type: "uppercase", sourceVariable: "A" },
        { id: "s2", type: "uppercase", sourceVariable: "A", targetVariable: "B" },
      ] as never)
    ).toEqual(["A", "B"]);
  });
});

describe("hostnameForNewForm", () => {
  it("gives the host name without the port, also for IP hosts", () => {
    expect(hostnameForNewForm("https://app.example.com:8443/x?y=1")).toBe("app.example.com");
    expect(hostnameForNewForm("http://10.0.0.5:3000/")).toBe("10.0.0.5");
  });

  it("gives an empty field for browser pages, bad URLs and no URL", () => {
    expect(hostnameForNewForm("chrome://extensions")).toBe("");
    expect(hostnameForNewForm("not a url")).toBe("");
    expect(hostnameForNewForm(null)).toBe("");
  });
});

describe("targetFieldsOf", () => {
  it("reads the first trigger", () => {
    const c = { id: "c", name: "n", triggers: [{ type: "domain", pattern: "a.com", matchType: "regex" }] } as Configuration;
    expect(targetFieldsOf(c)).toEqual({ domain: "a.com", matchType: "regex" });
  });

  it("gives an empty exact target when there is no trigger", () => {
    expect(targetFieldsOf({ id: "c", name: "n" } as Configuration)).toEqual({ domain: "", matchType: "exact" });
  });
});

describe("checkNameAndTarget", () => {
  it("requires a name first", () => {
    expect(checkNameAndTarget(" ", "", "exact")).toEqual({
      ok: false,
      error: { field: "name", message: "Configuration name is required" },
    });
  });

  it("requires a target, with a message for the match type", () => {
    expect(checkNameAndTarget("n", " ", "exact")).toMatchObject({ error: { field: "target" } });
    expect(checkNameAndTarget("n", " ", "regex")).toMatchObject({
      error: { field: "regex", message: "Regular expression is required" },
    });
  });

  it("rejects an invalid regular expression", () => {
    const r = checkNameAndTarget("n", "(", "regex");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.message).toStartWith("Invalid regular expression:");
  });

  it("keeps a valid regex unchanged, also in slash form", () => {
    expect(checkNameAndTarget(" n ", "/^a\\.com$/i", "regex")).toEqual({
      ok: true,
      value: { name: "n", pattern: "/^a\\.com$/i" },
    });
  });

  it("strips protocol, path and port from an exact target", () => {
    expect(checkNameAndTarget("n", "HTTPS://App.Example.com:8080/a/b", "exact")).toEqual({
      ok: true,
      value: { name: "n", pattern: "app.example.com" },
    });
    expect(checkNameAndTarget("n", "http://10.0.0.5:3000/", "exact")).toMatchObject({
      value: { pattern: "10.0.0.5" },
    });
  });
});

describe("storedPredicateProblem", () => {
  const actions = [
    { type: "page_border", predicate: "$NOPE == 'x'" },
    { type: "page_border", predicate: "$A == 'x'" },
  ] as Action[];

  it("reports the first invalid predicate with its 1-based number", () => {
    expect(storedPredicateProblem(actions, new Set(["A"]), null)).toStartWith("Action #1 predicate:");
  });

  it("skips the action in the open editor", () => {
    expect(storedPredicateProblem(actions, new Set(["A"]), 0)).toBeNull();
  });
});

describe("configurationUpdate and newConfiguration", () => {
  const form: ConfigurationFormResult = {
    name: "N",
    trigger: { type: "domain", pattern: "a.com", matchType: "exact" },
    extractions: [],
    transformations: [],
    actions: [],
  };

  it("replaces the first trigger and keeps the others", () => {
    const existing = {
      id: "c",
      name: "old",
      triggers: [
        { type: "domain", pattern: "old.com" },
        { type: "domain", pattern: "keep.com" },
      ],
    } as Configuration;
    expect(configurationUpdate(existing, form).triggers).toEqual([form.trigger, existing.triggers![1]]);
  });

  it("makes an active configuration with one trigger", () => {
    expect(newConfiguration(form, "id-1")).toEqual({
      id: "id-1",
      name: "N",
      isActive: true,
      triggers: [form.trigger],
      extractions: [],
      transformations: [],
      actions: [],
    });
  });
});
