import { describe, expect, test } from "bun:test";
import { computeActionOutcome, explainPredicate, type ActionOutcomeResult } from "./outcome";
import { parsePredicate } from "./predicate";

describe("specs/04-action/predicates/spec.md rules 9-10", () => {
  const config = {
    name: "Test Config",
    extractions: [
      { type: "local-storage" as const, key: "env", targetVariable: "ENV" },
      { type: "local-storage" as const, key: "role", targetVariable: "ROLE" },
      { type: "local-storage" as const, key: "debug", targetVariable: "DEBUG" },
    ],
    transformations: [],
  };

  describe("Scenario Outline: Each action has exactly one outcome", () => {
    const examples = [
      { enabled: true, predicate: "", outcome: "shown" },
      { enabled: true, predicate: "$ROLE == 'viewer'", outcome: "shown" },
      { enabled: true, predicate: "$ROLE == 'admin'", outcome: "skipped-condition" },
      { enabled: true, predicate: "$ROLE ==", outcome: "skipped-invalid" },
      { enabled: true, predicate: "$RLOE == 'viewer'", outcome: "skipped-invalid" },
      { enabled: false, predicate: "$ROLE == 'viewer'", outcome: "skipped-disabled" },
      { enabled: false, predicate: "$ROLE ==", outcome: "skipped-disabled" },
    ];

    for (const ex of examples) {
      test(`enabled=${ex.enabled}, predicate="${ex.predicate}" -> ${ex.outcome}`, () => {
        const vars = { ROLE: "viewer", ENV: "prod" };
        const result: ActionOutcomeResult = computeActionOutcome(
          { enabled: ex.enabled, predicate: ex.predicate },
          config,
          vars
        );
        expect(result.outcome).toBe(ex.outcome as ActionOutcomeResult["outcome"]);
      });
    }
  });

  describe("Explanation and deciding clause", () => {
    test('The deciding clause of a false "and" is its first false operand', () => {
      const vars = { ENV: "prod", ROLE: "viewer" };
      const parsed = parsePredicate("$ENV == 'prod' and $ROLE == 'admin'");
      if (!parsed.ok) throw new Error("parse failed");

      const exp = explainPredicate(parsed.ast, vars);
      expect(exp.result).toBe(false);
      expect(exp.decidingClause.text).toBe("$ROLE == 'admin'");
      expect(exp.decidingClause.variables).toEqual([
        { name: "ROLE", state: "value", value: "viewer" },
      ]);
      expect(exp.decidingClause.formatted).toBe('False: $ROLE == \'admin\' ($ROLE is "viewer")');
    });

    test('The deciding clause of a true "or" is its first true operand', () => {
      const vars = { ENV: "staging" };
      const parsed = parsePredicate("$ENV == 'prod' or $ENV == 'staging'");
      if (!parsed.ok) throw new Error("parse failed");

      const exp = explainPredicate(parsed.ast, vars);
      expect(exp.result).toBe(true);
      expect(exp.decidingClause.text).toBe("$ENV == 'staging'");
      expect(exp.decidingClause.formatted).toContain('True: $ENV == \'staging\' ($ENV is "staging")');
    });

    test("A missing value is explained as missing", () => {
      const vars = { DEBUG: undefined };
      const parsed = parsePredicate("$DEBUG");
      if (!parsed.ok) throw new Error("parse failed");

      const exp = explainPredicate(parsed.ast, vars);
      expect(exp.result).toBe(false);
      expect(exp.decidingClause.variables).toEqual([
        { name: "DEBUG", state: "missing" },
      ]);
      expect(exp.decidingClause.formatted).toBe("False: $DEBUG ($DEBUG is missing)");
    });

    test("The trace evaluates the nodes that short-circuit evaluation skips", () => {
      const vars = { ENV: "dev", ROLE: "admin" };
      const parsed = parsePredicate("$ENV == 'prod' and $ROLE == 'admin'");
      if (!parsed.ok) throw new Error("parse failed");

      const exp = explainPredicate(parsed.ast, vars);
      expect(exp.result).toBe(false);
      expect(exp.trace.right?.result).toBe(true);
      expect(exp.trace.right?.source).toBe("$ROLE == 'admin'");
    });

    test("XOR deciding clause is the xor node itself", () => {
      const vars = { ENV: "prod", ROLE: "admin" };
      const parsed = parsePredicate("$ENV == 'prod' xor $ROLE == 'admin'");
      if (!parsed.ok) throw new Error("parse failed");

      const exp = explainPredicate(parsed.ast, vars);
      expect(exp.result).toBe(false);
      expect(exp.decidingClause.text).toBe("$ENV == 'prod' xor $ROLE == 'admin'");
    });
  });
});

describe("Deciding clause of not (specs/04-action/predicates/spec.md rule 10)", () => {
  const explain = (expr: string, vars: Record<string, string | undefined>) => {
    const parsed = parsePredicate(expr);
    if (!parsed.ok) throw new Error(parsed.error);
    return explainPredicate(parsed.ast, vars);
  };

  test('The deciding clause of "not" is the "not" node itself', () => {
    const exp = explain("not defined $DEBUG", {});
    expect(exp.result).toBe(true);
    expect(exp.decidingClause.text).toBe("not defined $DEBUG");
    expect(exp.decidingClause.result).toBe(true);
    expect(exp.decidingClause.formatted).toBe("True: not defined $DEBUG ($DEBUG is missing)");
  });

  test('A "not" around a comparison keeps its parentheses', () => {
    const exp = explain("not ($URL contains 'test')", { URL: "https://example.com/test" });
    expect(exp.result).toBe(false);
    expect(exp.decidingClause.formatted).toBe(
      'False: not ($URL contains \'test\') ($URL is "https://example.com/test")'
    );
  });

  test('"is not one of" names the whole list', () => {
    const exp = explain("not ($ENV == 'a' or $ENV == 'b')", { ENV: "prod" });
    expect(exp.decidingClause.formatted).toBe(
      'True: not ($ENV == \'a\' or $ENV == \'b\') ($ENV is "prod")'
    );
  });

  test('A false "and" with a "not" operand names that "not" node', () => {
    const exp = explain("$ENV == 'prod' and not defined $DEBUG", { ENV: "prod", DEBUG: "1" });
    expect(exp.result).toBe(false);
    expect(exp.decidingClause.formatted).toBe('False: not defined $DEBUG ($DEBUG is "1")');
  });

  test("The clause result always equals the root result for not-rooted predicates", () => {
    for (const expr of ["not defined $X", "not $X", "not ($X == 'a')", "not ($X == 'a' and $Y == 'b')"]) {
      for (const vars of [{}, { X: "a" }, { X: "a", Y: "b" }, { X: "" }]) {
        const exp = explain(expr, vars);
        expect(exp.decidingClause.result).toBe(exp.result);
      }
    }
  });
});
