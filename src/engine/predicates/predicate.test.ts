import { describe, expect, test } from "bun:test";
import { evaluatePredicateAst, parsePredicate, undeclaredVariables } from "./predicate";
import { resolveVariables } from "../pipeline/variable-resolution";
import { actionPredicatePasses, declaredVariables } from "./action-gate";
import { configurationSchema } from "../../schema/configuration";
import { getActiveBanners, resolveTabActions, urlContextFromUrl } from "../pipeline/pipeline-evaluator";
import { getConfigurationStatuses } from "../pipeline/configuration-status";
import type { PageEvaluationContext } from "../context/page-context";

type Vars = Record<string, string | undefined>;

function evaluate(source: string, vars: Vars): boolean {
  const parsed = parsePredicate(source);
  if (!parsed.ok) throw new Error(`${parsed.error} at ${parsed.position}`);
  return evaluatePredicateAst(parsed.ast, vars);
}

describe("predicates spec: Action Predicate Evaluation", () => {
  test("Unconditional action runs alongside conditional action", () => {
    const conf = configurationSchema.parse({
      id: "scenario-1",
      name: "Scenario 1",
      triggers: [{ type: "domain", pattern: "*" }],
      extractions: [{ type: "query", targetVariable: "ROLE", paramKey: "role" }],
      actions: [
        { type: "tab_title", mode: "prefix", text: "[STAGING]" },
        { type: "page_border", color: "#f00", width: "4px", predicate: "$ROLE == 'admin'" },
      ],
    });
    const ctx = urlContextFromUrl("https://example.com/?role=viewer") as PageEvaluationContext;
    expect(resolveTabActions(conf, ctx).map((a) => a.text)).toEqual(["[STAGING]"]);
    expect(getActiveBanners([conf], ctx)).toEqual([]);
  });

  test("Evaluating AND logic", () => {
    expect(evaluate("($ENV == 'prod' and $ROLE == 'admin')", { ENV: "prod", ROLE: "admin" })).toBe(true);
  });

  test("Evaluating OR logic", () => {
    expect(
      evaluate("($CLUSTER == 'eu-west' or $CLUSTER == 'us-east')", { CLUSTER: "us-east", FALLBACK: "false" })
    ).toBe(true);
  });

  const xor: Array<[string, string, boolean]> = [
    ["true", "false", true],
    ["false", "true", true],
    ["true", "true", false],
    ["false", "false", false],
  ];
  for (const [a, b, expected] of xor) {
    test(`Evaluating XOR logic: A=${a}, B=${b} -> ${expected}`, () => {
      expect(evaluate("($A == 'true' xor $B == 'true')", { A: a, B: b })).toBe(expected);
    });
  }

  test("Evaluating NOT logic with parentheses", () => {
    expect(evaluate("not ($IS_MAINTENANCE == 'true')", { IS_MAINTENANCE: "true" })).toBe(false);
  });

  test("Complex nested expression with parentheses", () => {
    expect(
      evaluate(
        "(($REGION == 'us-east' or $REGION == 'us-west') and (not ($ROLE == 'guest') xor $DEBUG == 'true'))",
        { REGION: "us-east", ROLE: "developer", DEBUG: "false" }
      )
    ).toBe(true);
  });

  test("the spec's JSON example parses and evaluates", () => {
    const src = "($ROLE == 'admin' and ($ENV == 'prod' xor not $DEBUG_MODE))";
    expect(evaluate(src, { ROLE: "admin", ENV: "prod", DEBUG_MODE: "" })).toBe(false);
    expect(evaluate(src, { ROLE: "admin", ENV: "prod", DEBUG_MODE: "on" })).toBe(true);
  });

  describe("Missing, empty and defined values are distinct", () => {
    const P = { V: "prod" };
    const E = { V: "" };
    const U = { V: undefined };
    const rows: Array<[Vars, string, boolean]> = [
      [P, "$V == 'prod'", true],
      [E, "$V == 'prod'", false],
      [U, "$V == 'prod'", false],
      [P, "$V != 'prod'", false],
      [E, "$V != 'prod'", true],
      [U, "$V != 'prod'", true],
      [E, "$V == ''", true],
      [U, "$V == ''", false],
      [E, "$V", false],
      [U, "$V", false],
      [E, "defined $V", true],
      [U, "defined $V", false],
      [U, "not defined $V", true],
      [U, "not ($V == 'prod')", true],
    ];
    for (const [vars, src, expected] of rows) {
      test(`${JSON.stringify(vars.V)}: ${src} -> ${expected}`, () => {
        expect(evaluate(src, vars)).toBe(expected);
      });
    }
    test("rule 5 table rows not in the Gherkin outline", () => {
      expect(evaluate("$V != ''", P)).toBe(true);
      expect(evaluate("$V != ''", E)).toBe(false);
      expect(evaluate("$V != ''", U)).toBe(true);
      expect(evaluate("$V contains 'pr'", P)).toBe(true);
      expect(evaluate("$V contains 'pr'", E)).toBe(false);
      expect(evaluate("$V contains 'pr'", U)).toBe(false);
      expect(evaluate("$V", P)).toBe(true);
      expect(evaluate("defined $V", P)).toBe(true);
    });
  });
});

describe("parser", () => {
  test("not applies to the whole comparison that follows it", () => {
    expect(evaluate("not $V == 'x'", { V: "x" })).toBe(false);
    expect(evaluate("not $V == 'x'", { V: "y" })).toBe(true);
  });

  test("precedence: and binds tighter than xor, xor tighter than or", () => {
    // true or (false xor (true and false)) = true
    expect(evaluate("$A == '1' or $B == '1' xor $C == '1' and $D == '1'", { A: "1", B: "0", C: "1", D: "0" })).toBe(true);
    // (true and true) xor true = false
    expect(evaluate("$A == '1' and $B == '1' xor $C == '1'", { A: "1", B: "1", C: "1" })).toBe(false);
  });

  test("double quotes, escapes, a literal on the left and upper-case keywords", () => {
    expect(evaluate(`$V == "it's"`, { V: "it's" })).toBe(true);
    expect(evaluate("$V == 'it\\'s'", { V: "it's" })).toBe(true);
    expect(evaluate("'prod' == $V", { V: "prod" })).toBe(true);
    expect(evaluate("$A == 'x' AND NOT $B == 'y'", { A: "x", B: "z" })).toBe(true);
  });

  test("reports the variables it uses, without $", () => {
    const parsed = parsePredicate("$A == 'x' or defined $B or $A contains $C");
    expect(parsed.ok && parsed.variables.sort()).toEqual(["A", "B", "C"]);
  });

  const errors: Array<[string, number]> = [
    ["$V = 'x'", 3],
    ["$V == 'x", 6],
    ["($V == 'x'", 10],
    ["$V == prod", 6],
    ["$V ==", 5],
    ["$V == 'x' $W", 10],
    ["defined 'x'", 8],
    ["$ == 'x'", 0],
    ["", 0],
  ];
  for (const [src, position] of errors) {
    test(`syntax error with position: ${JSON.stringify(src)}`, () => {
      const parsed = parsePredicate(src);
      expect(parsed.ok).toBe(false);
      if (!parsed.ok) expect(parsed.position).toBe(position);
    });
  }
});

describe("action gate", () => {
  const config = configurationSchema.parse({
    id: "c",
    name: "Gate",
    triggers: [{ type: "domain", pattern: "*" }],
    extractions: [
      { type: "domain", sourceVariable: "SUBDOMAIN_1", targetVariable: "ENV_CODE" },
      { type: "query", targetVariable: "$ROLE", paramKey: "role" },
    ],
    transformations: [{ id: "t1", operation: "to-upper", sourceVariable: "ENV_CODE", targetVariable: "ENV" }],
    actions: [],
  });

  test("declared variables are extraction and step targets, without $", () => {
    expect([...declaredVariables(config)].sort()).toEqual(["ENV", "ENV_CODE", "ROLE"]);
  });

  test("no predicate or an empty predicate always runs", () => {
    expect(actionPredicatePasses(undefined, config, {})).toBe(true);
    expect(actionPredicatePasses("   ", config, {})).toBe(true);
  });

  test("A declared but missing variable does not fail the whole predicate", () => {
    expect(actionPredicatePasses("$ENV_CODE != 'dev'", config, { ENV_CODE: undefined })).toBe(true);
  });

  test("An undeclared variable makes the predicate false", () => {
    expect(actionPredicatePasses("$EVN != 'dev'", config, { ENV: "PROD" })).toBe(false);
  });

  test("undeclaredVariables names the undeclared variable without $", () => {
    const parsed = parsePredicate("$EVN != 'dev' and $ENV == 'PROD'");
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(undeclaredVariables(parsed, declaredVariables(config))).toEqual(["EVN"]);
  });

  test("a null predicate runs; a predicate that is not a string is false and does not throw", () => {
    expect(actionPredicatePasses(null, config, {})).toBe(true);
    expect(actionPredicatePasses(42, config, {})).toBe(false);
    expect(actionPredicatePasses({ op: "==" }, config, {})).toBe(false);
  });

  test("names such as toString and constructor never read Object.prototype", () => {
    const protoConfig = configurationSchema.parse({
      ...config,
      extractions: [
        { type: "query", targetVariable: "toString", paramKey: "a" },
        { type: "query", targetVariable: "constructor", paramKey: "b" },
      ],
    });
    expect(actionPredicatePasses("defined $toString", protoConfig, {})).toBe(false);
    expect(actionPredicatePasses("$constructor contains 'x'", protoConfig, {})).toBe(false);
    expect(actionPredicatePasses("$toString != 'x'", protoConfig, {})).toBe(true);
  });

  test("a syntax error makes the predicate false and does not throw", () => {
    expect(actionPredicatePasses("$ENV = 'PROD'", config, { ENV: "PROD" })).toBe(false);
  });
});

describe("pipeline: predicates gate banners, borders, badges and tab titles", () => {
  const config = configurationSchema.parse({
    id: "gated",
    name: "Gated",
    triggers: [{ type: "domain", pattern: "*" }],
    extractions: [{ type: "query", targetVariable: "ROLE", paramKey: "role" }],
    actions: [
      { type: "tab_title", mode: "prefix", text: "[ALWAYS] " },
      { type: "tab_title", mode: "prefix", text: "[ADMIN] ", predicate: "$ROLE == 'admin'" },
      { type: "banner", position: "top", color: "#000", content: "not admin", predicate: "$ROLE != 'admin'" },
      { type: "page_border", color: "#f00", width: "4px", predicate: "$ROLE == 'admin'" },
      { type: "corner_badge", position: "top-right", color: "#f00", content: "BAD", predicate: "$EVN == 'x'" },
    ],
  });

  const urls = ["https://app.example.com", "https://app.example.com:8443", "http://10.0.0.5:3000", "http://localhost:4100"];
  for (const base of urls) {
    test(`admin vs missing role on ${base}`, () => {
      const admin = urlContextFromUrl(`${base}/?role=admin`) as PageEvaluationContext;
      expect(resolveTabActions(config, admin).map((a) => a.text)).toEqual(["[ALWAYS] ", "[ADMIN] "]);
      const adminIndicators = getActiveBanners([config], admin);
      expect(adminIndicators).toHaveLength(1);
      expect(adminIndicators[0].text).not.toBe("not admin");

      const missing = urlContextFromUrl(`${base}/`) as PageEvaluationContext;
      expect(resolveTabActions(config, missing).map((a) => a.text)).toEqual(["[ALWAYS] "]);
      const missingIndicators = getActiveBanners([config], missing);
      expect(missingIndicators.map((b) => b.text)).toEqual(["not admin"]);
    });
  }

  describe("A declared but missing variable does not fail the whole predicate (full pipeline)", () => {
    const subdomain = configurationSchema.parse({
      id: "sub",
      name: "Subdomain",
      triggers: [{ type: "domain", pattern: "*" }],
      extractions: [{ type: "domain", sourceVariable: "SUBDOMAIN_1", targetVariable: "ENV_CODE" }],
      actions: [
        { type: "tab_title", mode: "prefix", text: "[NOT DEV] ", predicate: "$ENV_CODE != 'dev'" },
        { type: "tab_title", mode: "prefix", text: "[EMPTY] ", predicate: "$ENV_CODE == ''" },
        { type: "tab_title", mode: "prefix", text: "[DEFINED] ", predicate: "defined $ENV_CODE" },
        { type: "tab_title", mode: "prefix", text: "[MISSING] ", predicate: "not defined $ENV_CODE" },
      ],
    });
    for (const url of ["https://example.com", "https://example.com:8443", "http://10.0.0.5:3000", "http://10.0.0.5"]) {
      test(`ENV_CODE is missing, not empty, on ${url}`, () => {
        const ctx = urlContextFromUrl(`${url}/`) as PageEvaluationContext;
        const vars = resolveVariables(subdomain, ctx);
        expect("ENV_CODE" in vars).toBe(true);
        expect(vars.ENV_CODE).toBeUndefined();
        expect(resolveTabActions(subdomain, ctx).map((a) => a.text)).toEqual(["[NOT DEV] ", "[MISSING] "]);
      });
    }
    test("ENV_CODE is defined on dev.example.com:8443", () => {
      const ctx = urlContextFromUrl("https://dev.example.com:8443/") as PageEvaluationContext;
      expect(resolveTabActions(subdomain, ctx).map((a) => a.text)).toEqual(["[DEFINED] "]);
    });
  });

  test("gated-off actions do not change configuration status", () => {
    const allOff = configurationSchema.parse({ ...config, id: "off", actions: [config.actions[1]] });
    const ctx = urlContextFromUrl("https://app.example.com/") as PageEvaluationContext;
    expect(getActiveBanners([allOff], ctx)).toEqual([]);
    const statuses = getConfigurationStatuses([allOff], "https://app.example.com/");
    expect(statuses[0].status).toBe("applied");
  });
});
