import { describe, expect, test } from "bun:test";
import { executeTransformations } from "./transform-evaluator";
import type { Transformation } from "../../schema/configuration";
import { compilePattern } from "../regex";

const run = (step: Record<string, unknown>, input: string | undefined) =>
  executeTransformations([{ id: "t", sourceVariable: "IN", operation: "regex-replace", ...step } as Transformation], {
    IN: input,
  }).IN;

describe("find-replace spec: regex-replace", () => {
  test("Regex replace with capture group backreference", () => {
    expect(run({ pattern: "^feature\\/([A-Z]+-\\d+).*", replacement: "[$1]", flags: "i" }, "feature/ISSUE-104-login-fix")).toBe(
      "[ISSUE-104]"
    );
  });
  test("the spec's JSON example: v-prefixed version to its major", () => {
    expect(run({ pattern: "^v?(\\d+)\\..*", replacement: "v$1", flags: "i" }, "v12.4.1")).toBe("v12");
    expect(run({ pattern: "^v?(\\d+)\\..*", replacement: "v$1", flags: "i" }, "3.0")).toBe("v3");
  });
  test("Invalid regular expression clears optional to undefined", () => {
    const out = executeTransformations(
      [{ id: "t", operation: "regex-replace", sourceVariable: "TEXT", targetVariable: "R", pattern: "([a-z", replacement: "new-val" }],
      { TEXT: "some-input", R: "old" }
    );
    expect("R" in out).toBe(true);
    expect(out.R).toBeUndefined();
  });
  test("Unsupported lookahead clears optional to undefined", () => {
    expect(run({ pattern: "prod(?=-eu)", replacement: "live" }, "prod-eu")).toBeUndefined();
  });
  test("a backreference inside the pattern or an invalid flag clears the value", () => {
    expect(run({ pattern: "(a)\\1", replacement: "x" }, "aa")).toBeUndefined();
    expect(run({ pattern: "a", replacement: "x", flags: "y" }, "a")).toBeUndefined();
    expect(run({ pattern: "a", replacement: "x", flags: "gg" }, "a")).toBeUndefined();
  });
  test("an invalid flag clears the value even when the pattern is empty", () => {
    expect(run({ pattern: "", replacement: "x", flags: "y" }, "hello")).toBeUndefined();
  });
  test("unsupported lookbehind clears the value", () => {
    expect(run({ pattern: "(?<=a)b", replacement: "x" }, "ab")).toBeUndefined();
    expect(run({ pattern: "(?<!a)b", replacement: "x" }, "cb")).toBeUndefined();
  });
  test("a missing input clears a target that already had a value", () => {
    const out = executeTransformations(
      [{ id: "t", operation: "regex-replace", sourceVariable: "TEXT", targetVariable: "TARGET", pattern: "a", replacement: "b" }],
      { TEXT: undefined, TARGET: "initial" }
    );
    expect("TARGET" in out).toBe(true);
    expect(out.TARGET).toBeUndefined();
  });
  test("A catastrophic backtracking pattern finishes inside the time budget", () => {
    const input = "a".repeat(10_000) + "!";
    const t0 = performance.now();
    const out = run({ pattern: "(a+)+$", replacement: "x" }, input);
    expect(performance.now() - t0).toBeLessThan(100);
    expect(out).toBe(input);
  });
  test("default flags are g (all matches); a provided value replaces them", () => {
    expect(run({ pattern: "o", replacement: "0" }, "foo boo")).toBe("f00 b00");
    expect(run({ pattern: "o", replacement: "0", flags: "" }, "foo boo")).toBe("f0o boo");
    expect(run({ pattern: "O", replacement: "0", flags: "i" }, "foo")).toBe("f0o");
    expect(run({ pattern: "O", replacement: "0", flags: "gi" }, "foo")).toBe("f00");
  });
  test("an empty pattern returns the input; replacement defaults to ''", () => {
    expect(run({ pattern: "", replacement: "x" }, "abc")).toBe("abc");
    expect(run({ pattern: "-\\d+" }, "build-42")).toBe("build");
  });
  test("$&, $<name>, $$, $` and $' expand as in JavaScript", () => {
    expect(run({ pattern: "b", replacement: "[$&]" }, "abc")).toBe("a[b]c");
    expect(run({ pattern: "(?<env>[a-z]+)-(\\d+)", replacement: "$<env>#$2" }, "prod-7")).toBe("prod#7");
    expect(run({ pattern: "b", replacement: "$$" }, "abc")).toBe("a$c");
    expect(run({ pattern: "b", replacement: "<$`|$'>" }, "abc")).toBe("a<a|c>c");
  });
  test("a group that did not take part inserts ''; unknown group numbers stay literal", () => {
    expect(run({ pattern: "a(x)?b", replacement: "[$1]" }, "ab")).toBe("[]");
    expect(run({ pattern: "(a)", replacement: "$2$0" }, "a")).toBe("$2$0");
  });
  test("two-digit group references use two digits only when that group exists", () => {
    const pattern = "(a)(b)(c)(d)(e)(f)(g)(h)(i)(j)(k)";
    expect(run({ pattern, replacement: "$11" }, "abcdefghijk")).toBe("k");
    expect(run({ pattern: "(a)", replacement: "$10" }, "a")).toBe("a0");
  });
  test("empty matches advance, including over a surrogate pair, and never loop", () => {
    expect(run({ pattern: "x*", replacement: "-" }, "ab")).toBe("-a-b-");
    expect(run({ pattern: "", replacement: "-" }, "ab")).toBe("ab");
    expect(run({ pattern: "x*", replacement: "-" }, "😀")).toBe("-😀-");
  });
  test("an undefined input stays undefined; an empty input is a normal value", () => {
    expect(run({ pattern: "a", replacement: "b" }, undefined)).toBeUndefined();
    expect(run({ pattern: "^$", replacement: "EMPTY" }, "")).toBe("EMPTY");
  });
});

describe("compilePattern().replace", () => {
  test("first match only when all is false", () => {
    const c = compilePattern("o");
    expect(c.ok && c.matcher.replace("foo", "0", false)).toBe("f0o");
    expect(c.ok && c.matcher.replace("foo", "0", true)).toBe("f00");
  });
});
