import type { Configuration } from "../../schema/configuration";
import { isEnabled } from "../../schema/values";
import {
  parsePredicate,
  type Operand,
  type PredicateNode,
  type Variables,
} from "./predicate";
import { validatePredicate, type PredicateProblem } from "./validate";
import { declaredVariables } from "./action-gate";

export type ActionOutcomeType =
  | "shown"
  | "skipped-condition"
  | "skipped-disabled"
  | "skipped-invalid";

export type ValueState = "value" | "empty" | "missing";

export interface VariableValueInfo {
  name: string;
  state: ValueState;
  value?: string;
}

export interface ExplanationTraceNode {
  kind: "or" | "xor" | "and" | "not" | "defined" | "truthy" | "compare";
  source: string;
  result: boolean;
  variables: VariableValueInfo[];
  left?: ExplanationTraceNode;
  right?: ExplanationTraceNode;
  operand?: ExplanationTraceNode;
}

export interface DecidingClause {
  text: string;
  result: boolean;
  variables: VariableValueInfo[];
  formatted: string;
}

export interface PredicateExplanation {
  result: boolean;
  trace: ExplanationTraceNode;
  decidingClause: DecidingClause;
}

export interface ActionOutcomeResult {
  outcome: ActionOutcomeType;
  problem?: PredicateProblem;
  explanation?: PredicateExplanation;
}

function getVarInfo(vars: Variables, name: string): VariableValueInfo {
  if (!Object.prototype.hasOwnProperty.call(vars, name) || vars[name] === undefined) {
    return { name, state: "missing" };
  }
  const val = vars[name];
  if (val === "") {
    return { name, state: "empty" };
  }
  return { name, state: "value", value: val };
}

function formatOperand(op: Operand): string {
  if (op.kind === "var") return `$${op.name}`;
  return `'${op.value}'`;
}

function operandRawValue(op: Operand, vars: Variables): string | undefined {
  if (op.kind === "string") return op.value;
  if (!Object.prototype.hasOwnProperty.call(vars, op.name)) return undefined;
  return vars[op.name];
}

function mergeVars(a: VariableValueInfo[], b: VariableValueInfo[]): VariableValueInfo[] {
  const seen = new Set<string>();
  const res: VariableValueInfo[] = [];
  for (const item of [...a, ...b]) {
    if (!seen.has(item.name)) {
      seen.add(item.name);
      res.push(item);
    }
  }
  return res;
}

function buildTrace(node: PredicateNode, vars: Variables): ExplanationTraceNode {
  switch (node.kind) {
    case "or":
    case "xor":
    case "and": {
      const left = buildTrace(node.left, vars);
      const right = buildTrace(node.right, vars);
      let result = false;
      if (node.kind === "or") result = left.result || right.result;
      else if (node.kind === "xor") result = left.result !== right.result;
      else if (node.kind === "and") result = left.result && right.result;
      return {
        kind: node.kind,
        source: `${left.source} ${node.kind} ${right.source}`,
        result,
        variables: mergeVars(left.variables, right.variables),
        left,
        right,
      };
    }
    case "not": {
      const operand = buildTrace(node.operand, vars);
      // A comparison also gets parentheses: `not $URL contains 'x'` reads like `(not $URL) contains 'x'`.
      const needsParens =
        operand.kind === "or" || operand.kind === "xor" || operand.kind === "and" || operand.kind === "compare";
      return {
        kind: "not",
        source: needsParens ? `not (${operand.source})` : `not ${operand.source}`,
        result: !operand.result,
        variables: operand.variables,
        operand,
      };
    }
    case "defined": {
      const info = getVarInfo(vars, node.name);
      return {
        kind: "defined",
        source: `defined $${node.name}`,
        result: info.state !== "missing",
        variables: [info],
      };
    }
    case "truthy": {
      if (node.operand.kind === "var") {
        const info = getVarInfo(vars, node.operand.name);
        return {
          kind: "truthy",
          source: `$${node.operand.name}`,
          result: info.state === "value",
          variables: [info],
        };
      }
      return {
        kind: "truthy",
        source: `'${node.operand.value}'`,
        result: node.operand.value !== "",
        variables: [],
      };
    }
    case "compare": {
      const varsList: VariableValueInfo[] = [];
      if (node.left.kind === "var") varsList.push(getVarInfo(vars, node.left.name));
      if (node.right.kind === "var") varsList.push(getVarInfo(vars, node.right.name));

      const a = operandRawValue(node.left, vars);
      const b = operandRawValue(node.right, vars);
      let result = false;
      if (node.op === "contains") {
        result = a !== undefined && b !== undefined && a.includes(b);
      } else {
        const equal = a !== undefined && b !== undefined && a === b;
        result = node.op === "==" ? equal : !equal;
      }

      return {
        kind: "compare",
        source: `${formatOperand(node.left)} ${node.op} ${formatOperand(node.right)}`,
        result,
        variables: varsList,
      };
    }
  }
}

function formatDecidingClause(text: string, result: boolean, variables: VariableValueInfo[]): string {
  const prefix = result ? "True" : "False";
  if (variables.length === 0) {
    return `${prefix}: ${text}`;
  }
  const varDetails = variables
    .map((v) => {
      if (v.state === "value") return `$${v.name} is "${v.value}"`;
      if (v.state === "empty") return `$${v.name} is empty`;
      return `$${v.name} is missing`;
    })
    .join(", ");
  return `${prefix}: ${text} (${varDetails})`;
}

function findDecidingClause(trace: ExplanationTraceNode): DecidingClause {
  switch (trace.kind) {
    // `not X` decides as a whole, so the clause result always equals the shown result (rule 10).
    case "compare":
    case "defined":
    case "truthy":
    case "not":
      return {
        text: trace.source,
        result: trace.result,
        variables: trace.variables,
        formatted: formatDecidingClause(trace.source, trace.result, trace.variables),
      };
    case "and": {
      if (!trace.result) {
        if (!trace.left!.result) return findDecidingClause(trace.left!);
        return findDecidingClause(trace.right!);
      }
      return {
        text: trace.source,
        result: true,
        variables: trace.variables,
        formatted: formatDecidingClause(trace.source, true, trace.variables),
      };
    }
    case "or": {
      if (trace.result) {
        if (trace.left!.result) return findDecidingClause(trace.left!);
        return findDecidingClause(trace.right!);
      }
      return {
        text: trace.source,
        result: false,
        variables: trace.variables,
        formatted: formatDecidingClause(trace.source, false, trace.variables),
      };
    }
    case "xor": {
      return {
        text: trace.source,
        result: trace.result,
        variables: trace.variables,
        formatted: formatDecidingClause(trace.source, trace.result, trace.variables),
      };
    }
  }
}

/**
 * Computes the explanation trace and deciding clause for an AST.
 * (specs/04-action/predicates/spec.md rule 10).
 */
export function explainPredicate(node: PredicateNode, vars: Variables): PredicateExplanation {
  const trace = buildTrace(node, vars);
  const decidingClause = findDecidingClause(trace);
  return {
    result: trace.result,
    trace,
    decidingClause,
  };
}

/**
 * Computes the single outcome of an action on a page.
 * (specs/04-action/predicates/spec.md rule 9).
 */
export function computeActionOutcome(
  action: { enabled?: boolean; predicate?: unknown },
  config: Pick<Configuration, "extractions" | "transformations" | "name">,
  variables: Variables | undefined
): ActionOutcomeResult {
  // 1. skipped-disabled
  if (!isEnabled(action)) {
    return { outcome: "skipped-disabled" };
  }

  const { predicate } = action;

  // 2. skipped-invalid (not string)
  if (predicate !== undefined && predicate !== null && typeof predicate !== "string") {
    return {
      outcome: "skipped-invalid",
      problem: {
        kind: "syntax",
        position: 0,
        span: { start: 0, end: 0 },
        message: `Predicate must be a string, got ${typeof predicate}`,
      },
    };
  }

  // Omitted or empty predicate is unconditionally shown
  if (predicate === undefined || predicate === null || (predicate as string).trim() === "") {
    return { outcome: "shown" };
  }

  const predStr = predicate as string;
  const declared = declaredVariables(config);
  const problem = validatePredicate(predStr, declared);
  if (problem) {
    return { outcome: "skipped-invalid", problem };
  }

  const parsed = parsePredicate(predStr);
  if (!parsed.ok) {
    return {
      outcome: "skipped-invalid",
      problem: {
        kind: "syntax",
        position: parsed.position,
        span: { start: parsed.start, end: parsed.end },
        message: parsed.error,
      },
    };
  }

  const explanation = explainPredicate(parsed.ast, variables ?? {});
  if (!explanation.result) {
    return {
      outcome: "skipped-condition",
      explanation,
    };
  }

  return {
    outcome: "shown",
    explanation,
  };
}
