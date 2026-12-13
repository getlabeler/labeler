import { describe, expect, it } from "bun:test";
import type { Action, Configuration, Extraction } from "../../schema";
import { evaluateTrigger } from "../../engine/triggers/trigger-evaluator";
import type { ExtractionData } from "../molecules/ExtractionRow";
import {
  buildExtractions,
  buildFormExtraction,
  buildFormTrigger,
  checkNameAndTarget,
  configurationUpdate,
  declaredVariableNames,
  extractionRowErrors,
  extractionVariableNames,
  formatValidationIssue,
  hostnameForNewForm,
  newConfiguration,
  rowsFromExtractions,
  storedPredicateProblem,
  storedVariableName,
  targetFieldsOf,
  validateEditorConfiguration,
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
  it("maps Domain dropdown choices to canonical v1 domain, subdomain, and url.hostname objects", () => {
    expect(buildFormExtraction(row({ domainLevel: "TLD", targetVariable: "$SITE" }))).toEqual({
      type: "domain",
      part: "tld",
      targetVariable: "SITE",
    });
    expect(buildFormExtraction(row({ domainLevel: "DOMAIN", targetVariable: "D" }))).toEqual({
      type: "domain",
      part: "domain",
      targetVariable: "D",
    });
    expect(buildFormExtraction(row({ domainLevel: "HOSTNAME", targetVariable: "H" }))).toEqual({
      type: "url",
      part: "hostname",
      targetVariable: "H",
    });
    expect(buildFormExtraction(row({ domainLevel: "SUBDOMAIN_2", targetVariable: "S2" }))).toEqual({
      type: "subdomain",
      index: 2,
      targetVariable: "S2",
    });
    expect(buildFormExtraction(row({ domainLevel: "SUBDOMAIN_N", subdomainIndex: 4, targetVariable: "S4" }))).toEqual({
      type: "subdomain",
      index: 4,
      targetVariable: "S4",
    });
  });

  it("defaults the domain level to HOSTNAME (url.hostname) and subdomain index to 1", () => {
    expect(buildFormExtraction(row({}))).toEqual({ type: "url", part: "hostname", targetVariable: "X" });
    expect(buildFormExtraction(row({ domainLevel: "SUBDOMAIN_N" }))).toEqual({
      type: "subdomain",
      index: 1,
      targetVariable: "X",
    });
  });

  it("builds canonical v1 path, query and hash extractions", () => {
    expect(buildFormExtraction(row({ source: "path", defaultValue: "d" }))).toEqual({
      type: "url",
      part: "pathname",
      targetVariable: "X",
      defaultValue: "d",
    });
    expect(buildFormExtraction(row({ source: "query", queryKey: "env" }))).toEqual({
      type: "query",
      key: "env",
      targetVariable: "X",
    });
    expect(buildFormExtraction(row({ source: "query" }))).toMatchObject({ type: "query", key: "param" });
    expect(buildFormExtraction(row({ source: "hash" }))).toEqual({
      type: "url",
      part: "hash",
      targetVariable: "X",
    });
  });
});

describe("buildExtractions and rowsFromExtractions", () => {
  it("drops editable rows without a target variable and keeps preserved rows unchanged", () => {
    const capture: Extraction = {
      type: "url",
      part: "href",
      capture: { pattern: "/t/(\\w+)" },
      targetVariable: "TENANT",
    };
    const rows: ExtractionData[] = [
      row({ targetVariable: "  " }),
      row({ targetVariable: "", preserved: capture }),
      row({ source: "path", targetVariable: "P" }),
    ];
    const built = buildExtractions(rows);
    expect(built).toHaveLength(2);
    expect(built[0]).toBe(capture);
    expect(built[1]).toEqual({ type: "url", part: "pathname", targetVariable: "P" });
  });

  it("round-trips editable canonical v1 extractions and keeps stored-only fields", () => {
    const stored: Extraction[] = [
      { id: "e1", type: "query", key: "env", targetVariable: "ENV", defaultValue: "dev" },
      { id: "e2", type: "url", part: "pathname", targetVariable: "P" },
      { id: "e3", type: "url", part: "hostname", targetVariable: "H" },
      { id: "e4", type: "domain", part: "tld", targetVariable: "T" },
      { id: "e5", type: "subdomain", index: 2, targetVariable: "S2" },
      { id: "e6", type: "subdomain", index: 5, targetVariable: "S5" },
    ];
    const rows = rowsFromExtractions(stored);
    expect(rows[0]).toMatchObject({ id: "e1", source: "query", queryKey: "env", targetVariable: "ENV" });
    expect(rows[2]).toMatchObject({ id: "e3", source: "domain", domainLevel: "HOSTNAME" });
    expect(rows[4]).toMatchObject({ id: "e5", source: "domain", domainLevel: "SUBDOMAIN_2" });
    expect(rows[5]).toMatchObject({ id: "e6", source: "domain", domainLevel: "SUBDOMAIN_N", subdomainIndex: 5 });
    expect(buildExtractions(rows)).toEqual(stored);
  });

  it("makes read-only rows for extractions the editor cannot edit", () => {
    const capture: Extraction = {
      type: "url",
      part: "href",
      capture: { pattern: "/t/(\\w+)" },
      targetVariable: "TENANT",
    };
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
        { id: "s1", operation: "to-upper", sourceVariable: "A" },
        { id: "s2", operation: "to-upper", sourceVariable: "A", targetVariable: "B" },
      ])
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

describe("targetFieldsOf and buildFormTrigger", () => {
  it("reads host and regex triggers", () => {
    const regexCfg = {
      id: "c",
      name: "n",
      triggers: [{ type: "regex", pattern: "^https://a\\.com" }],
    } satisfies Configuration;
    expect(targetFieldsOf(regexCfg)).toEqual({ domain: "^https://a\\.com", matchType: "regex" });

    const hostCfg = {
      id: "c",
      name: "n",
      triggers: [{ type: "host", pattern: "a.com" }],
    } satisfies Configuration;
    expect(targetFieldsOf(hostCfg)).toEqual({ domain: "a.com", matchType: "exact" });
  });

  it("preserves includeSubdomains on host triggers and target/caseSensitive on regex triggers", () => {
    expect(buildFormTrigger("b.com", "exact", { type: "host", pattern: "a.com", includeSubdomains: true })).toEqual({
      type: "host",
      pattern: "b.com",
      includeSubdomains: true,
    });
    expect(
      buildFormTrigger("^/admin", "regex", { type: "regex", pattern: "^/old", target: "path", caseSensitive: true })
    ).toEqual({
      type: "regex",
      pattern: "^/admin",
      target: "path",
      caseSensitive: true,
    });
    expect(buildFormTrigger("b.com", "exact", { type: "regex", pattern: "a", target: "path" })).toEqual({
      type: "host",
      pattern: "b.com",
    });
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

  it("keeps a valid regex unchanged", () => {
    expect(checkNameAndTarget(" n ", "^a\\.com$", "regex")).toEqual({
      ok: true,
      value: { name: "n", pattern: "^a\\.com$" },
    });
  });

  it("strips protocol and path while preserving explicit ports on a host target", () => {
    expect(checkNameAndTarget("n", "HTTPS://App.Example.com:8080/a/b", "exact")).toEqual({
      ok: true,
      value: { name: "n", pattern: "app.example.com:8080" },
    });
    expect(checkNameAndTarget("n", "http://10.0.0.5:3000/", "exact")).toMatchObject({
      value: { pattern: "10.0.0.5:3000" },
    });
    expect(checkNameAndTarget("Local", "localhost:3000", "exact")).toEqual({
      ok: true,
      value: { name: "Local", pattern: "localhost:3000" },
    });
    expect(checkNameAndTarget("n", "https://app.example.com/a/b?q=1#h", "exact")).toEqual({
      ok: true,
      value: { name: "n", pattern: "app.example.com" },
    });
  });

  it("unwraps /pattern/i host regex syntax and rejects unsupported /pattern/flags", () => {
    expect(checkNameAndTarget("n", "/^app\\.example\\.com$/i", "regex")).toEqual({
      ok: true,
      value: { name: "n", pattern: "^app\\.example\\.com$" },
    });
    expect(checkNameAndTarget("n", "/^app\\.example\\.com$/", "regex")).toEqual({
      ok: true,
      value: { name: "n", pattern: "^app\\.example\\.com$" },
    });
    const badFlags = checkNameAndTarget("n", "/^app\\.example\\.com$/g", "regex");
    expect(badFlags.ok).toBe(false);
    if (!badFlags.ok) expect(badFlags.error.field).toBe("regex");
  });
});

describe("storedPredicateProblem", () => {
  const actions: Action[] = [
    { type: "page-border", predicate: "$NOPE == 'x'" },
    { type: "page-border", predicate: "$A == 'x'" },
  ];

  it("reports the first invalid predicate with its 1-based number", () => {
    expect(storedPredicateProblem(actions, new Set(["A"]), null)).toStartWith("Action #1 predicate:");
  });

  it("skips the action in the open editor", () => {
    expect(storedPredicateProblem(actions, new Set(["A"]), 0)).toBeNull();
  });
});

describe("validateEditorConfiguration", () => {
  const base: Configuration = {
    id: "c1",
    name: "Prod",
    triggers: [{ type: "host", pattern: "prod.example.com" }],
    extractions: [{ id: "e1", type: "domain", part: "domain", targetVariable: "ENV" }],
    transformations: [],
    actions: [{ id: "a1", type: "banner", text: "{{$ENV}}" }],
  };

  it("passes a clean configuration", () => {
    expect(validateEditorConfiguration(base)).toEqual({ ok: true, blocking: [], warnings: [] });
  });

  it("blocks on Layer 2 errors (duplicate extraction targetVariable, undeclared template token)", () => {
    const dupVar = validateEditorConfiguration({
      ...base,
      extractions: [
        { id: "e1", type: "domain", part: "domain", targetVariable: "ENV" },
        { id: "e2", type: "domain", part: "tld", targetVariable: "ENV" },
      ],
    });
    expect(dupVar.ok).toBe(false);
    expect(formatValidationIssue(dupVar.blocking[0])).toStartWith("Extraction #2:");

    const badTpl = validateEditorConfiguration({
      ...base,
      actions: [{ id: "a1", type: "banner", text: "{{$MISSING}}" }],
    });
    expect(badTpl.ok).toBe(false);
    expect(formatValidationIssue(badTpl.blocking[0])).toStartWith("Action #1:");
  });

  it("blocks on predicate warnings in the editor, while keeping other warnings non-blocking", () => {
    const badPred = validateEditorConfiguration({
      ...base,
      actions: [{ id: "a1", type: "banner", text: "{{$ENV}}", predicate: "$NOPE == 'x'" }],
    });
    expect(badPred.ok).toBe(false);
    expect(formatValidationIssue(badPred.blocking[0])).toStartWith("Action #1 predicate:");

    const bareVar = validateEditorConfiguration({
      ...base,
      actions: [{ id: "a1", type: "banner", text: "Env: $ENV" }],
    });
    expect(bareVar.ok).toBe(true);
    expect(bareVar.warnings).toHaveLength(1);
  });
});

describe("configurationUpdate and newConfiguration", () => {
  const form: ConfigurationFormResult = {
    name: "N",
    trigger: { type: "host", pattern: "a.com" },
    extractions: [],
    transformations: [],
    actions: [],
  };

  it("replaces the first trigger and keeps the others", () => {
    const existing = {
      id: "c",
      name: "old",
      triggers: [
        { type: "host", pattern: "old.com" },
        { type: "host", pattern: "keep.com" },
      ],
    } satisfies Configuration;
    expect(configurationUpdate(existing, form).triggers).toEqual([form.trigger, existing.triggers[1]]);
  });

  it("makes a new enabled configuration omitting default enabled: true", () => {
    const created = newConfiguration(form, "id-1");
    expect(created).toEqual({
      id: "id-1",
      name: "N",
      triggers: [form.trigger],
      extractions: [],
      transformations: [],
      actions: [],
    });
    expect("enabled" in created).toBe(false);
  });
});

describe("regression tests (code review bugs 1, 4, 5, 6, 11)", () => {
  it("Bug 1: blocks invalid variable names in validateEditorConfiguration and extractionRowErrors, and rejects empty normalized host pattern", () => {
    const badVarCfg: Configuration = {
      id: "c1",
      name: "Test",
      triggers: [{ type: "host", pattern: "example.com" }],
      extractions: [{ type: "query", key: "k", targetVariable: "MY-VAR" }],
    };
    expect(validateEditorConfiguration(badVarCfg).ok).toBe(false);

    const badDigitVarCfg: Configuration = {
      id: "c1",
      name: "Test",
      triggers: [{ type: "host", pattern: "example.com" }],
      extractions: [{ type: "query", key: "k", targetVariable: "123BAD" }],
    };
    expect(validateEditorConfiguration(badDigitVarCfg).ok).toBe(false);

    const rowErrs = extractionRowErrors([
      row({ source: "query", queryKey: "k", targetVariable: "MY-VAR" }),
      row({ source: "domain", domainLevel: "DOMAIN", targetVariable: "123BAD" }),
    ]);
    expect(rowErrs[0]).toBeTruthy();
    expect(rowErrs[1]).toBeTruthy();

    const emptyHost = checkNameAndTarget("Test", "https://", "exact");
    expect(emptyHost.ok).toBe(false);
    if (!emptyHost.ok) {
      expect(emptyHost.error.field).toBe("target");
    }
  });

  it("Bug 4b: preserves stored extraction defaultValue: '' on unchanged round-trip", () => {
    const stored: Extraction[] = [{ type: "query", key: "k", targetVariable: "V", defaultValue: "" }];
    const built = buildExtractions(rowsFromExtractions(stored));
    expect(built[0].defaultValue).toBe("");
  });

  it("Bug 5: preserves :port on unchanged stored host trigger", () => {
    const existing = { type: "host" as const, pattern: "localhost:3000" };
    const checked = checkNameAndTarget("Local", "localhost:3000", "exact", existing);
    expect(checked).toEqual({ ok: true, value: { name: "Local", pattern: "localhost:3000" } });
  });

  it("Bug 6: does not synthesize React UI IDs onto id-less stored extractions on unchanged save", () => {
    const stored: Extraction[] = [{ type: "query", key: "env", targetVariable: "ENV" }];
    const built = buildExtractions(rowsFromExtractions(stored));
    expect(built).toEqual(stored);
    expect("id" in built[0]).toBe(false);
  });

  it("Bug 11: Stage 1 regex trigger emits target: 'host' so hostname patterns match", () => {
    const trigger = buildFormTrigger("^.*\\.labeler\\.test$", "regex");
    expect(trigger).toEqual({ type: "regex", target: "host", pattern: "^.*\\.labeler\\.test$" });
    const matched = evaluateTrigger(trigger, {
      hostname: "app.labeler.test",
      pathname: "/",
      search: "",
      href: "https://app.labeler.test/",
    });
    expect(matched).toBe(true);
  });
});

// specs/02-extract/title/spec.md rule 12: the Page title source.
describe("page title rows", () => {
  it("builds a title extraction with an optional pattern", () => {
    expect(buildFormExtraction(row({ source: "title", targetVariable: "PROJECT" }))).toEqual({
      type: "title",
      targetVariable: "PROJECT",
    });
    expect(
      buildFormExtraction(row({ source: "title", targetVariable: "PROJECT", pattern: "– (.+?) –", defaultValue: "n/a" }))
    ).toEqual({ type: "title", targetVariable: "PROJECT", defaultValue: "n/a", capture: { pattern: "– (.+?) –" } });
  });

  it("round-trips a stored title extraction and keeps capture.group", () => {
    const stored: Extraction = {
      id: "ext-1",
      type: "title",
      capture: { pattern: "(?<p>.+) – GCP", group: "p" },
      targetVariable: "PROJECT",
    };
    const rows = rowsFromExtractions([stored]);
    expect(rows[0]).toMatchObject({ source: "title", pattern: "(?<p>.+) – GCP" });
    expect(rows[0].preserved).toBeUndefined();
    expect(buildExtractions(rows)).toEqual([stored]);
  });

  it("drops the old source's fields when a row switches to Page title", () => {
    const stored: Extraction = { id: "ext-1", type: "meta", key: "user-login", jsonPath: "a", targetVariable: "U" };
    const [r] = rowsFromExtractions([stored]);
    expect(buildExtractions([{ ...r, source: "title", type: "title", pattern: undefined }])).toEqual([
      { id: "ext-1", type: "title", targetVariable: "U" },
    ]);
  });

  it("needs no key and reports an invalid pattern", () => {
    expect(extractionRowErrors([row({ source: "title", targetVariable: "P" })])).toEqual({});
    expect(extractionRowErrors([row({ source: "title", targetVariable: "P", pattern: "(" })])).toEqual({
      0: "Pattern is not a valid regular expression.",
    });
  });
});
