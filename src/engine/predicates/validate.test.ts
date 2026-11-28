import { describe, expect, test } from "bun:test";
import { validatePredicate } from "./validate";

const declared = new Set(["ENV", "ROLE"]);

describe("validatePredicate (editor check, same parser as the engine)", () => {
  test("an empty or blank predicate is valid: the action always runs", () => {
    expect(validatePredicate("", declared)).toBeNull();
    expect(validatePredicate("   ", declared)).toBeNull();
    expect(validatePredicate(undefined, declared)).toBeNull();
    expect(validatePredicate(null, declared)).toBeNull();
  });

  test("a valid predicate with declared variables has no problem", () => {
    expect(validatePredicate("$ENV == 'prod' and not defined $ROLE", declared)).toBeNull();
  });

  test("a syntax error reports token span and no character number", () => {
    const problem = validatePredicate("$ENV = 'prod'", declared);
    expect(problem?.kind).toBe("syntax");
    expect(problem?.message).not.toContain("character");
    expect(problem?.message).toContain("Use == to compare");
    if (problem?.kind === "syntax") {
      expect(problem.position).toBe(5);
      expect(problem.span).toEqual({ start: 5, end: 6 });
    }
  });

  test("syntax error examples from spec rule 8", () => {
    const cases = [
      { input: "$ENV = 'prod'", start: 5, end: 6, snippet: "Use == to compare" },
      { input: "$ENV == prod", start: 8, end: 12, snippet: "Put text in quotes" },
      { input: "$ENV == 'prod", start: 8, end: 13, snippet: "unclosed" },
      { input: "($ENV == 'prod'", start: 15, end: 15, snippet: '")"' },
      { input: "$ENV == 'prod' and", start: 18, end: 18, snippet: "too early" },
    ];
    for (const c of cases) {
      const prob = validatePredicate(c.input, declared);
      expect(prob?.kind).toBe("syntax");
      expect(prob?.message).not.toContain("character");
      expect(prob?.message.toLowerCase()).toContain(c.snippet.toLowerCase());
      if (prob?.kind === "syntax") {
        expect(prob.span).toEqual({ start: c.start, end: c.end });
      }
    }
  });

  test("an undeclared variable is named, with $", () => {
    const problem = validatePredicate("$EVN != 'dev'", declared);
    expect(problem?.kind).toBe("undeclared");
    expect(problem?.message).toContain("$EVN");
    if (problem?.kind === "undeclared") {
      expect(problem.names).toEqual(["EVN"]);
      expect(problem.spans).toEqual([{ start: 0, end: 4 }]);
    }
  });

  test("every occurrence of an undeclared variable is marked", () => {
    const problem = validatePredicate("$EVN == 'dev' or $EVN == 'qa'", new Set(["ENV"]));
    expect(problem?.kind).toBe("undeclared");
    expect(problem?.message).toContain("$EVN");
    if (problem?.kind === "undeclared") {
      expect(problem.names).toEqual(["EVN"]);
      expect(problem.spans).toEqual([
        { start: 0, end: 4 },
        { start: 17, end: 21 },
      ]);
    }
  });

  test("several undeclared variables are all named", () => {
    const problem = validatePredicate("$A == 'x' or $B == 'y' or $ENV == 'z'", declared);
    expect(problem?.message).toContain("$A, $B");
  });
});
