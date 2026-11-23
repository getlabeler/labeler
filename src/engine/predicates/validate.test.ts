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

  test("a syntax error reports a 1-based character position", () => {
    const problem = validatePredicate("$ENV = 'prod'", declared);
    expect(problem?.kind).toBe("syntax");
    expect(problem?.message).toContain("character 6");
    if (problem?.kind === "syntax") expect(problem.position).toBe(5);
  });

  test("an undeclared variable is named, with $", () => {
    const problem = validatePredicate("$EVN != 'dev'", declared);
    expect(problem?.kind).toBe("undeclared");
    expect(problem?.message).toContain("$EVN");
    if (problem?.kind === "undeclared") expect(problem.names).toEqual(["EVN"]);
  });

  test("several undeclared variables are all named", () => {
    const problem = validatePredicate("$A == 'x' or $B == 'y' or $ENV == 'z'", declared);
    expect(problem?.message).toContain("$A, $B");
  });
});
