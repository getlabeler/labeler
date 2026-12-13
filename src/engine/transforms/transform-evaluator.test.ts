import { describe, expect, test } from "bun:test";
import { executeTransformations, traceTransformations } from "./transform-evaluator";
import type { Transformation } from "../../schema/configuration";
import { configurationSchema } from "../../schema/configuration";
import { resolveVariables } from "../pipeline/variable-resolution";
import { getActiveBanners, resolveTabActions, urlContextFromUrl } from "../pipeline/pipeline-evaluator";
import type { PageEvaluationContext } from "../context/page-context";

const step = (s: Partial<Transformation> & Pick<Transformation, "operation">): Transformation =>
  ({ id: "t1", sourceVariable: "INPUT", ...s }) as Transformation;
const run1 = (operation: Transformation["operation"], input: string | undefined) =>
  executeTransformations([step({ operation })], { INPUT: input }).INPUT;

describe("string-transforms spec: Applying casing and trimming operations", () => {
  const examples: Array<[Transformation["operation"], string, string]> = [
    ["to-upper", "test-cluster", "TEST-CLUSTER"],
    ["to-lower", "PROD_WEST", "prod_west"],
    ["capitalize", "billing", "Billing"],
    ["capitalize", "BILLING", "Billing"],
    ["trim", "  staging  ", "staging"],
    ["trim", "   ", ""],
    ["to-upper", "", ""],
    ["to-upper", "istanbul", "ISTANBUL"],
    ["trim", " prod ", "prod"],
    ["capitalize", "éLAN", "Élan"],
  ];
  for (const [operation, input, expected] of examples) {
    test(`${operation}(${JSON.stringify(input)}) = ${JSON.stringify(expected)} and is defined`, () => {
      const out = run1(operation, input);
      expect(out).toBe(expected);
      expect(out).toBeDefined();
    });
  }

  test("trim removes line breaks and other Unicode whitespace", () => {
    expect(run1("trim", "\n\t prod　\r\n")).toBe("prod");
  });

  test("capitalize keeps a multi-code-point first character whole", () => {
    expect(run1("capitalize", "éLAN")).toBe("Élan");
    expect(run1("capitalize", "👩‍💻DEV")).toBe("👩‍💻dev");
  });

  test("casing does not depend on the locale", () => {
    expect(run1("to-upper", "i")).toBe("I");
    expect(run1("to-lower", "I")).toBe("i");
  });

  test("Undefined variable preserves cleared optional", () => {
    expect(run1("to-upper", undefined)).toBeUndefined();
  });
});

describe("transform-stage spec: Linear Variable Transformation Engine", () => {
  test("Zero transformations passes variables untouched", () => {
    const vars = { CLUSTER: "alpha-cluster-01" };
    expect(executeTransformations([], vars)).toEqual(vars);
    expect(executeTransformations(undefined, vars)).toEqual(vars);
  });

  test("In-place mutation updates source variable", () => {
    const out = executeTransformations([step({ operation: "to-upper", sourceVariable: "ENV" })], { ENV: "staging" });
    expect(out.ENV).toBe("STAGING");
  });

  test("New target variable assignment preserves source variable", () => {
    const out = executeTransformations(
      [step({ operation: "to-upper", sourceVariable: "RAW", targetVariable: "UPPER" })],
      { RAW: "qa-west-01" }
    );
    expect(out.RAW).toBe("qa-west-01");
    expect(out.UPPER).toBe("QA-WEST-01");
  });

  test("Target variable is overwritten by the step result", () => {
    const out = executeTransformations(
      [step({ operation: "to-upper", sourceVariable: "ENV", targetVariable: "LABEL" })],
      { ENV: "prod", LABEL: "old" }
    );
    expect(out.LABEL).toBe("PROD");
  });

  test("Sequential multi-step chaining across variables", () => {
    const out = executeTransformations(
      [
        step({ id: "1", operation: "trim", sourceVariable: "RAW", targetVariable: "SECTION" }),
        step({ id: "2", operation: "to-upper", sourceVariable: "SECTION" }),
      ],
      { RAW: "  invoices " }
    );
    expect(out.RAW).toBe("  invoices ");
    expect(out.SECTION).toBe("INVOICES");
  });

  test("A step can use a variable produced by an earlier step, but not a later one", () => {
    const out = executeTransformations(
      [
        step({ id: "1", operation: "to-upper", sourceVariable: "LATER", targetVariable: "EARLY" }),
        step({ id: "2", operation: "trim", sourceVariable: "RAW", targetVariable: "LATER" }),
      ],
      { RAW: " x " }
    );
    expect("EARLY" in out).toBe(true);
    expect(out.EARLY).toBeUndefined();
    expect(out.LATER).toBe("x");
  });

  test("the input object is not changed", () => {
    const vars = { ENV: "dev" };
    executeTransformations([step({ operation: "to-upper", sourceVariable: "ENV" })], vars);
    expect(vars.ENV).toBe("dev");
  });

  test("a $NAME input key is stored bare, so an in-place step leaves no stale copy", () => {
    const out = executeTransformations([step({ operation: "to-upper", sourceVariable: "ENV" })], { $ENV: "staging" });
    expect(out).toEqual({ ENV: "STAGING" });
  });

  test("names such as toString and constructor never read Object.prototype", () => {
    const out = executeTransformations(
      [
        step({ id: "1", operation: "to-upper", sourceVariable: "toString", targetVariable: "A" }),
        step({ id: "2", operation: "to-upper", sourceVariable: "constructor", targetVariable: "B" }),
      ],
      {}
    );
    expect(out.A).toBeUndefined();
    expect(out.B).toBeUndefined();
  });

  test("a step that throws gives undefined, is logged and does not stop later steps", () => {
    const out = executeTransformations(
      [
        step({ id: "1", operation: "to-upper", sourceVariable: "BAD", targetVariable: "R" }),
        step({ id: "2", operation: "to-upper", sourceVariable: "OK" }),
      ],
      { BAD: 42 as unknown as string, R: "old", OK: "fine" }
    );
    expect("R" in out).toBe(true);
    expect(out.R).toBeUndefined();
    expect(out.OK).toBe("FINE");
  });

  test("an unknown operation (for example from a newer version) leaves the variables unchanged", () => {
    const out = executeTransformations(
      [step({ operation: "future-op", sourceVariable: "ENV", targetVariable: "NAME" } as never)],
      { ENV: "dev" }
    );
    expect(out).toEqual({ ENV: "dev" });
  });
});

describe("fallbacks spec: Optional Variable Semantics and Error Resilience", () => {
  test("Chained transformation skips execution when input is undefined", () => {
    const out = executeTransformations(
      [step({ operation: "to-upper", sourceVariable: "DATA", targetVariable: "RESULT" })],
      { DATA: undefined }
    );
    expect("RESULT" in out).toBe(true);
    expect(out.RESULT).toBeUndefined();
  });

  test("Undefined input clears a target that already had a value", () => {
    const out = executeTransformations(
      [step({ operation: "to-upper", sourceVariable: "DATA", targetVariable: "RESULT" })],
      { DATA: undefined, RESULT: "old" }
    );
    expect(out.RESULT).toBeUndefined();
  });

  test("A source that nothing produced is treated as undefined", () => {
    const out = executeTransformations([step({ operation: "to-upper", sourceVariable: "NOPE", targetVariable: "R" })], {});
    expect(out.R).toBeUndefined();
  });

  test("Empty string is preserved through transformations", () => {
    const out = executeTransformations(
      [step({ operation: "to-upper", sourceVariable: "DATA", targetVariable: "RESULT" })],
      { DATA: "" }
    );
    expect(out.RESULT).toBe("");
    expect(out.RESULT).toBeDefined();
  });
});

describe("coalesce operation (operation #14, specs/03-transform/fallbacks/spec.md)", () => {
  test("returns sourceVariable when it is defined", () => {
    const out = executeTransformations(
      [{ id: "c1", operation: "coalesce", sourceVariable: "SESSION", others: ["LOCAL", "FALLBACK"], targetVariable: "EMAIL" }],
      { SESSION: "s@example.com", LOCAL: "l@example.com" }
    );
    expect(out.EMAIL).toBe("s@example.com");
  });

  test("selects first defined variable from others when sourceVariable is undefined", () => {
    const out = executeTransformations(
      [{ id: "c1", operation: "coalesce", sourceVariable: "SESSION", others: ["LOCAL", "FALLBACK"], targetVariable: "EMAIL" }],
      { SESSION: undefined, LOCAL: "ops@example.com", FALLBACK: "fallback@example.com" }
    );
    expect(out.EMAIL).toBe("ops@example.com");
  });

  test("falls through multiple undefined variables to later fallback", () => {
    const out = executeTransformations(
      [{ id: "c1", operation: "coalesce", sourceVariable: "A", others: ["B", "C"], targetVariable: "OUT" }],
      { A: undefined, C: "third" }
    );
    expect(out.OUT).toBe("third");
  });

  test("preserves empty string by default (skipEmpty omitted or false)", () => {
    const outDefault = executeTransformations(
      [{ id: "c1", operation: "coalesce", sourceVariable: "PRIMARY", others: ["SECONDARY"], targetVariable: "RESULT" }],
      { PRIMARY: "", SECONDARY: "fallback" }
    );
    expect(outDefault.RESULT).toBe("");
    expect(outDefault.RESULT).toBeDefined();

    const outFalse = executeTransformations(
      [
        {
          id: "c1",
          operation: "coalesce",
          sourceVariable: "PRIMARY",
          others: ["SECONDARY"],
          targetVariable: "RESULT",
          skipEmpty: false,
        },
      ],
      { PRIMARY: "", SECONDARY: "fallback" }
    );
    expect(outFalse.RESULT).toBe("");
  });

  test("skips empty strings when skipEmpty is true", () => {
    const out = executeTransformations(
      [
        {
          id: "c1",
          operation: "coalesce",
          sourceVariable: "PRIMARY",
          others: ["SECONDARY", "TERTIARY"],
          targetVariable: "RESULT",
          skipEmpty: true,
        },
      ],
      { PRIMARY: "", SECONDARY: "", TERTIARY: "real-value" }
    );
    expect(out.RESULT).toBe("real-value");
  });

  test("outputs undefined (and overwrites existing target) when no candidate satisfies condition", () => {
    const { variables, trace } = traceTransformations(
      [
        {
          id: "c1",
          operation: "coalesce",
          sourceVariable: "PRIMARY",
          others: ["SECONDARY"],
          targetVariable: "RESULT",
        },
      ],
      { PRIMARY: undefined, SECONDARY: undefined, RESULT: "stale" }
    );
    expect("RESULT" in variables).toBe(true);
    expect(variables.RESULT).toBeUndefined();
    expect(trace[0].value).toBeUndefined();
    expect(trace[0].reason).toBeDefined();

    const skipRes = traceTransformations(
      [
        {
          id: "c2",
          operation: "coalesce",
          sourceVariable: "PRIMARY",
          others: ["SECONDARY"],
          targetVariable: "RESULT",
          skipEmpty: true,
        },
      ],
      { PRIMARY: "", SECONDARY: "" }
    );
    expect(skipRes.variables.RESULT).toBeUndefined();
    expect(skipRes.trace[0].reason).toContain("empty");
  });

  test("updates sourceVariable in place when targetVariable is omitted", () => {
    const out = executeTransformations(
      [{ id: "c1", operation: "coalesce", sourceVariable: "EMAIL", others: ["BACKUP_EMAIL"] }],
      { EMAIL: undefined, BACKUP_EMAIL: "backup@example.com" }
    );
    expect(out.EMAIL).toBe("backup@example.com");
  });

  test("does not read Object.prototype properties for candidate names", () => {
    const out = executeTransformations(
      [{ id: "c1", operation: "coalesce", sourceVariable: "toString", others: ["constructor"], targetVariable: "OUT" }],
      {}
    );
    expect(out.OUT).toBeUndefined();
  });
});

describe("pipeline: transformations run after extraction for every indicator path", () => {
  const config = configurationSchema.parse({
    id: "c",
    name: "C",
    triggers: [{ type: "host", pattern: "*" }],
    extractions: [
      { type: "subdomain", index: 1, targetVariable: "ENV" },
      { type: "query", key: "team", targetVariable: "TEAM" },
    ],
    transformations: [
      { id: "t1", operation: "to-upper", sourceVariable: "ENV" },
      { id: "t2", operation: "capitalize", sourceVariable: "TEAM", targetVariable: "TEAM_NAME" },
    ],
    actions: [
      { type: "banner", position: "top", color: "#000", text: "{{$ENV}} / {{$TEAM_NAME}}" },
      { type: "browser-tab", mode: "prefix", text: "[{{$ENV}}] " },
    ],
  });

  const cases: Array<[string, string, string]> = [
    ["https://dev.example.com/?team=BILLING", "DEV / Billing", "[DEV] "],
    ["https://dev.example.com:8443/?team=billing", "DEV / Billing", "[DEV] "],
    ["http://10.0.0.5:3000/?team=ops", " / Ops", "[] "],
    ["http://10.0.0.5/?team=ops", " / Ops", "[] "],
    ["http://localhost:4100/", " / ", "[] "],
  ];
  for (const [url, banner, tab] of cases) {
    test(`banner and tab title for ${url}`, () => {
      const ctx = urlContextFromUrl(url) as PageEvaluationContext;
      expect(getActiveBanners([config], ctx)[0].text).toBe(banner);
      expect(resolveTabActions(config, ctx)[0].text).toBe(tab);
    });
  }

  for (const url of ["http://10.0.0.5:3000/", "http://10.0.0.5/", "https://example.com/", "https://example.com:8443/"]) {
    test(`missing values stay undefined, never "", after the Transform stage on ${url}`, () => {
      const vars = resolveVariables(config, urlContextFromUrl(url) as PageEvaluationContext);
      for (const name of ["ENV", "TEAM", "TEAM_NAME"]) {
        expect(name in vars).toBe(true);
        expect(vars[name]).toBeUndefined();
        expect(vars[name]).not.toBe("");
      }
    });
  }
});

describe("StepTrace.input (the value a step receives)", () => {
  test("is the source value before the step, also when the step changes it in place", () => {
    const { trace } = traceTransformations(
      [
        { id: "a", operation: "to-upper", sourceVariable: "ENV" },
        { id: "b", operation: "lookup", sourceVariable: "ENV", map: { DEV: "Development" } },
      ],
      { ENV: "dev" }
    );
    expect(trace.map((t) => t.input)).toEqual(["dev", "DEV"]);
  });

  // Review finding 3: a draft step with no source must not read the variable "".
  test("is undefined for a step with an empty source, even when an earlier step wrote to it", () => {
    const { trace } = traceTransformations(
      [
        { id: "a", operation: "lookup", sourceVariable: "", map: {}, default: "PROD" },
        { id: "b", operation: "lookup", sourceVariable: "", map: {} },
      ] as Transformation[],
      {}
    );
    expect(trace[1].input).toBeUndefined();
  });

  // Review finding 4: a step that does not run receives nothing.
  test("is undefined for a skipped (unsupported) operation", () => {
    const { trace } = traceTransformations(
      [{ id: "u", operation: "future-op", sourceVariable: "ENV" } as unknown as Transformation],
      { ENV: "dev" }
    );
    expect(trace[0].skipped).toBe(true);
    expect(trace[0].input).toBeUndefined();
  });
});

