import type { Rule } from "../../schema/labeler-rules";

/**
 * Compares an actual value against an expected value using an operator.
 */
export function compareValues(
  actual: string | null,
  operator: Rule["operator"],
  expected: string
): boolean {
  if (actual === null) return false;

  switch (operator) {
    case "=":
      return actual === expected;
    case "contains":
      return actual.includes(expected);
    case "<":
    case "<=":
    case ">":
    case ">=": {
      const numActual = Number(actual);
      const numExpected = Number(expected);
      if (!isNaN(numActual) && !isNaN(numExpected)) {
        if (operator === "<") return numActual < numExpected;
        if (operator === "<=") return numActual <= numExpected;
        if (operator === ">") return numActual > numExpected;
        if (operator === ">=") return numActual >= numExpected;
      }
      if (operator === "<") return actual < expected;
      if (operator === "<=") return actual <= expected;
      if (operator === ">") return actual > expected;
      if (operator === ">=") return actual >= expected;
      return false;
    }
    default:
      return false;
  }
}
