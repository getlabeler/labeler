import { describe, expect, test } from "bun:test";
import { evaluatePredicateAst, parsePredicate } from "./predicate";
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

  test("gated-off actions do not change configuration status", () => {
    const allOff = configurationSchema.parse({ ...config, id: "off", actions: [config.actions[1]] });
    const ctx = urlContextFromUrl("https://app.example.com/") as PageEvaluationContext;
    expect(getActiveBanners([allOff], ctx)).toEqual([]);
    const statuses = getConfigurationStatuses([allOff], "https://app.example.com/");
    expect(statuses[0].status).toBe("applied");
  });
});
