import type { Label, Rule } from "../../schema/labeler-rules";
import type { PageEvaluationContext } from "../context/page-context";
import { extractValue } from "../context/page-context";
import { compareValues } from "./comparison";

/**
 * Evaluates whether a single rule passes against the context.
 */
export function evaluateRule(rule: Rule, ctx: PageEvaluationContext): boolean {
  const actualValue = extractValue(rule.dataSource, rule.accessor, ctx);
  return compareValues(actualValue, rule.operator, rule.value);
}

/**
 * Evaluates all legacy rules within a label.
 */
export function evaluateLabel(label: Label, ctx: PageEvaluationContext): boolean {
  if (label.isActive === false) return false;
  if (!label.rules || label.rules.length === 0) return true;

  let result = evaluateRule(label.rules[0], ctx);

  for (let i = 1; i < label.rules.length; i++) {
    const prevRule = label.rules[i - 1];
    const currentRule = label.rules[i];
    const combinator = prevRule.combinator || "and";
    const currentResult = evaluateRule(currentRule, ctx);

    if (combinator === "or") {
      result = result || currentResult;
    } else {
      result = result && currentResult;
    }
  }

  return result;
}
