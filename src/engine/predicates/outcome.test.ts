import { describe, expect, test } from "bun:test";
import { computeActionOutcome, explainPredicate, type ActionOutcomeResult } from "./outcome";
import { parsePredicate } from "./predicate";

describe("specs/04-action/predicates/spec.md rules 9-10", () => {
  const config = {
    name: "Test Config",
    extractions: [
      { type: "localStorage" as const, key: "env", targetVariable: "ENV" },
      { type: "localStorage" as const, key: "role", targetVariable: "ROLE" },
      { type: "localStorage" as const, key: "debug", targetVariable: "DEBUG" },
    ],
    transformations: [],
  };

  describe("Scenario Outline: Each action has exactly one outcome", () => {
    const examples = [
      { isActive: true, predicate: "", outcome: "shown" },
      { isActive: true, predicate: "$ROLE == 'viewer'", outcome: "shown" },
      { isActive: true, predicate: "$ROLE == 'admin'", outcome: "skipped-condition" },
      { isActive: true, predicate: "$ROLE ==", outcome: "skipped-invalid" },
      { isActive: true, predicate: "$RLOE == 'viewer'", outcome: "skipped-invalid" },
      { isActive: false, predicate: "$ROLE == 'viewer'", outcome: "skipped-disabled" },
      { isActive: false, predicate: "$ROLE ==", outcome: "skipped-disabled" },
    ];

    for (const ex of examples) {
      test(`isActive=${ex.isActive}, predicate="${ex.predicate}" -> ${ex.outcome}`, () => {
        const vars = { ROLE: "viewer", ENV: "prod" };
        const result: ActionOutcomeResult = computeActionOutcome(
          { isActive: ex.isActive, predicate: ex.predicate },
          config,
          vars
        );
        expect(result.outcome).toBe(ex.outcome as any);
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
