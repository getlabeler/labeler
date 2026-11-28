import { describe, expect, test } from "bun:test";
import { evaluatePredicateAst, parsePredicate } from "./predicate";
import {
  formatVisualSentence,
  predicateToVisualModel,
  recognizeVisualModel,
  serializeVisualModel,
  type VisualModel,
} from "./visual-model";

describe("specs/06-user-interface/condition-workbench/spec.md rules 4-6 Visual model", () => {
  test("recognizes single row forms", () => {
    const cases: Array<{ expr: string; model: VisualModel }> = [
      {
        expr: "$ENV == 'prod'",
        model: { join: "and", rows: [{ variable: "ENV", test: "is", value: "prod" }] },
      },
      {
        expr: "$ENV != 'staging'",
        model: { join: "and", rows: [{ variable: "ENV", test: "is not", value: "staging" }] },
      },
      {
        expr: "$URL contains 'test'",
        model: { join: "and", rows: [{ variable: "URL", test: "contains", value: "test" }] },
      },
      {
        expr: "not ($URL contains 'test')",
        model: { join: "and", rows: [{ variable: "URL", test: "does not contain", value: "test" }] },
      },
      {
        expr: "$V",
        model: { join: "and", rows: [{ variable: "V", test: "has a value" }] },
      },
      {
        expr: "$V == ''",
        model: { join: "and", rows: [{ variable: "V", test: "is empty" }] },
      },
      {
        expr: "not defined $V",
        model: { join: "and", rows: [{ variable: "V", test: "is missing" }] },
      },
      {
        expr: "defined $V",
        model: { join: "and", rows: [{ variable: "V", test: "is present" }] },
      },
      {
        expr: "($ENV == 'prod' or $ENV == 'staging')",
        model: {
          join: "and",
          rows: [{ variable: "ENV", test: "is one of", values: ["prod", "staging"] }],
        },
      },
      {
        expr: "not ($ENV == 'prod' or $ENV == 'staging')",
        model: {
          join: "and",
          rows: [{ variable: "ENV", test: "is not one of", values: ["prod", "staging"] }],
        },
      },
    ];

    for (const c of cases) {
      const parsed = parsePredicate(c.expr);
      if (!parsed.ok) throw new Error(`Parse failed for ${c.expr}`);
      const recognized = recognizeVisualModel(parsed.ast);
      expect(recognized).toEqual(c.model);
    }
  });

  test("recognizes AND rows with 'is one of' compound", () => {
    const expr = "($ENV == 'prod' or $ENV == 'staging') and $ROLE != 'admin'";
    const parsed = parsePredicate(expr);
    if (!parsed.ok) throw new Error("Parse failed");

    const model = recognizeVisualModel(parsed.ast);
    expect(model).toEqual({
      join: "and",
      rows: [
        { variable: "ENV", test: "is one of", values: ["prod", "staging"] },
        { variable: "ROLE", test: "is not", value: "admin" },
      ],
    });
  });

  test("recognizes XOR with exactly 2 rows", () => {
    const expr = "$A == '1' xor $B == '2'";
    const parsed = parsePredicate(expr);
    if (!parsed.ok) throw new Error("Parse failed");

    const model = recognizeVisualModel(parsed.ast);
    expect(model).toEqual({
      join: "xor",
      rows: [
        { variable: "A", test: "is", value: "1" },
        { variable: "B", test: "is", value: "2" },
      ],
    });
  });

  test("rejects XOR with 3 or more parts (Formula only)", () => {
    const expr = "$A == '1' xor $B == '2' xor $C == '3'";
    const parsed = parsePredicate(expr);
    if (!parsed.ok) throw new Error("Parse failed");

    const model = recognizeVisualModel(parsed.ast);
    expect(model).toBeNull();
  });

  test("rejects mixed AND/OR without common structure", () => {
    const expr = "$ENV == 'prod' and $ROLE == 'admin' or $DEBUG";
    const parsed = parsePredicate(expr);
    if (!parsed.ok) throw new Error("Parse failed");

    const model = recognizeVisualModel(parsed.ast);
    expect(model).toBeNull();
  });

  test("serializes canonical predicate text", () => {
    const model: VisualModel = {
      join: "and",
      rows: [
        { variable: "ENV", test: "is one of", values: ["prod", "staging"] },
        { variable: "ROLE", test: "is not", value: "admin" },
      ],
    };
    expect(serializeVisualModel(model)).toBe(
      "($ENV == 'prod' or $ENV == 'staging') and $ROLE != 'admin'"
    );
  });

  test("escapes quotes and backslashes in serialized canonical text", () => {
    const model: VisualModel = {
      join: "and",
      rows: [
        { variable: "PATH", test: "is", value: "C:\\Program Files\\App" },
        { variable: "NAME", test: "is", value: "O'Connor" },
      ],
    };
    expect(serializeVisualModel(model)).toBe(
      "$PATH == 'C:\\\\Program Files\\\\App' and $NAME == 'O\\'Connor'"
    );
  });

  test("round-trip: recognize(serialize(model)) reproduces model", () => {
    const model: VisualModel = {
      join: "xor",
      rows: [
        { variable: "ENV", test: "is one of", values: ["prod", "staging"] },
        { variable: "DEBUG", test: "has a value" },
      ],
    };
    const serialized = serializeVisualModel(model);
    const parsed = parsePredicate(serialized);
    if (!parsed.ok) throw new Error("Parse failed");
    const roundTripped = recognizeVisualModel(parsed.ast);
    expect(roundTripped).toEqual(model);
  });

  test("semantic equivalence: serialized predicate evaluates identical to original logic across value, empty, missing", () => {
    const model: VisualModel = {
      join: "and",
      rows: [
        { variable: "ENV", test: "is", value: "prod" },
        { variable: "ROLE", test: "is not", value: "admin" },
        { variable: "TENANT", test: "is empty" },
        { variable: "DEBUG", test: "is missing" },
        { variable: "OPT", test: "has a value" },
      ],
    };
    const serialized = serializeVisualModel(model);
    const parsed = parsePredicate(serialized);
    if (!parsed.ok) throw new Error("Parse failed");

    const testVars = [
      { ENV: "prod", ROLE: "viewer", TENANT: "", DEBUG: undefined, OPT: "yes" }, // all match -> true
      { ENV: "prod", ROLE: "admin", TENANT: "", DEBUG: undefined, OPT: "yes" }, // ROLE != admin fails -> false
      { ENV: "prod", ROLE: "viewer", TENANT: "acme", DEBUG: undefined, OPT: "yes" }, // TENANT empty fails -> false
      { ENV: "prod", ROLE: "viewer", TENANT: "", DEBUG: "true", OPT: "yes" }, // DEBUG missing fails -> false
      { ENV: "prod", ROLE: "viewer", TENANT: "", DEBUG: undefined, OPT: "" }, // OPT has value fails -> false
    ];

    for (const vars of testVars) {
      const astResult = evaluatePredicateAst(parsed.ast, vars);
      const manualResult =
        vars.ENV === "prod" &&
        vars.ROLE !== "admin" &&
        vars.TENANT === "" &&
        vars.DEBUG === undefined &&
        vars.OPT !== "" &&
        vars.OPT !== undefined;
      expect(astResult).toBe(manualResult);
    }
  });

  test("formats visual sentence for action card", () => {
    const model: VisualModel = {
      join: "and",
      rows: [
        { variable: "ENV", test: "is one of", values: ["prod", "staging"] },
        { variable: "ROLE", test: "is not", value: "admin" },
      ],
    };
    expect(formatVisualSentence(model)).toBe(
      'ENV is one of "prod", "staging" and ROLE is not "admin"'
    );

    const xorModel: VisualModel = {
      join: "xor",
      rows: [
        { variable: "A", test: "is", value: "1" },
        { variable: "B", test: "is", value: "2" },
      ],
    };
    expect(formatVisualSentence(xorModel)).toBe('A is "1", or B is "2", but not both');
  });
});

describe("Visual model round trip (review findings)", () => {
  test("an 'is not one of' row inside an 'or' join reopens in the Visual editor", () => {
    const model: VisualModel = {
      join: "or",
      rows: [
        { variable: "ENV", test: "is not one of", values: ["a", "b"] },
        { variable: "ROLE", test: "is", value: "admin" },
      ],
    };
    const text = serializeVisualModel(model);
    expect(predicateToVisualModel(text)).toEqual(model);
  });

  test("an 'or' join still reads each == test as its own 'is' row", () => {
    expect(predicateToVisualModel("$ENV == 'a' or $ENV == 'b' or $ROLE == 'x'")).toEqual({
      join: "or",
      rows: [
        { variable: "ENV", test: "is", value: "a" },
        { variable: "ENV", test: "is", value: "b" },
        { variable: "ROLE", test: "is", value: "x" },
      ],
    });
  });

  test("tests with an empty value that the Visual editor rejects are Formula only", () => {
    for (const expr of ["$ENV != ''", "$ENV contains ''", "not ($ENV contains '')", "'' != $ENV"]) {
      expect(predicateToVisualModel(expr)).toBeNull();
    }
    // "is empty" stays a Visual row.
    expect(predicateToVisualModel("$ENV == ''")).toEqual({
      join: "and",
      rows: [{ variable: "ENV", test: "is empty" }],
    });
  });
});
