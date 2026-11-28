import { parsePredicate, type PredicateNode } from "./predicate";

export type VisualJoin = "and" | "or" | "xor";

export type VisualTest =
  | "is"
  | "is not"
  | "contains"
  | "does not contain"
  | "is one of"
  | "is not one of"
  | "has a value"
  | "is empty"
  | "is missing"
  | "is present";

export interface VisualRow {
  variable: string;
  test: VisualTest;
  value?: string;
  values?: string[];
}

export interface VisualModel {
  join: VisualJoin;
  rows: VisualRow[];
}

function escapeString(val: string): string {
  return val.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

function flattenOrChain(node: PredicateNode): PredicateNode[] {
  if (node.kind === "or") {
    return [...flattenOrChain(node.left), ...flattenOrChain(node.right)];
  }
  return [node];
}

function flattenAndChain(node: PredicateNode): PredicateNode[] {
  if (node.kind === "and") {
    return [...flattenAndChain(node.left), ...flattenAndChain(node.right)];
  }
  return [node];
}

function recognizeIsOneOf(node: PredicateNode): VisualRow | null {
  const parts = flattenOrChain(node);
  if (parts.length < 2) return null;
  let varName: string | null = null;
  const values: string[] = [];
  for (const part of parts) {
    if (part.kind !== "compare" || part.op !== "==") return null;
    let vName: string | null = null;
    let strVal: string | null = null;
    if (part.left.kind === "var" && part.right.kind === "string") {
      vName = part.left.name;
      strVal = part.right.value;
    } else if (part.left.kind === "string" && part.right.kind === "var") {
      vName = part.right.name;
      strVal = part.left.value;
    } else {
      return null;
    }
    if (varName === null) {
      varName = vName;
    } else if (varName !== vName) {
      return null;
    }
    values.push(strVal);
  }
  if (!varName) return null;
  return {
    variable: varName,
    test: "is one of",
    values,
  };
}

/**
 * Recognizes one row. `allowIsOneOf` is false inside an `or` join, where each `==` test is its
 * own `is` row (rule 5). `is not one of` is always allowed: its `not (…)` wrapper keeps it apart
 * from the `or` chain, so a Visual `or` model with that row reopens in the Visual editor.
 * A test that needs a value but has an empty one is Formula only, because the Visual editor
 * shows a row error for it (rule 4) and the condition could not be saved again.
 */
function recognizeSingleRow(node: PredicateNode, allowIsOneOf: boolean): VisualRow | null {
  if (node.kind === "not") {
    const inner = recognizeIsOneOf(node.operand);
    if (inner) {
      return {
        variable: inner.variable,
        test: "is not one of",
        values: inner.values,
      };
    }
  }
  if (allowIsOneOf) {
    const isOneOfRow = recognizeIsOneOf(node);
    if (isOneOfRow) return isOneOfRow;
  }

  if (node.kind === "truthy" && node.operand.kind === "var") {
    return { variable: node.operand.name, test: "has a value" };
  }

  if (node.kind === "defined") {
    return { variable: node.name, test: "is present" };
  }

  if (node.kind === "not") {
    if (node.operand.kind === "defined") {
      return { variable: node.operand.name, test: "is missing" };
    }
    if (
      node.operand.kind === "compare" &&
      node.operand.op === "contains" &&
      node.operand.left.kind === "var" &&
      node.operand.right.kind === "string" &&
      node.operand.right.value !== ""
    ) {
      return {
        variable: node.operand.left.name,
        test: "does not contain",
        value: node.operand.right.value,
      };
    }
    return null;
  }

  if (node.kind === "compare") {
    if (node.left.kind === "var" && node.right.kind === "string") {
      if (node.op === "==") {
        if (node.right.value === "") {
          return { variable: node.left.name, test: "is empty" };
        }
        return { variable: node.left.name, test: "is", value: node.right.value };
      }
      if (node.op === "!=" && node.right.value !== "") {
        return { variable: node.left.name, test: "is not", value: node.right.value };
      }
      if (node.op === "contains" && node.right.value !== "") {
        return { variable: node.left.name, test: "contains", value: node.right.value };
      }
    }
    if (node.left.kind === "string" && node.right.kind === "var") {
      if (node.op === "==") {
        if (node.left.value === "") {
          return { variable: node.right.name, test: "is empty" };
        }
        return { variable: node.right.name, test: "is", value: node.left.value };
      }
      if (node.op === "!=" && node.left.value !== "") {
        return { variable: node.right.name, test: "is not", value: node.left.value };
      }
    }
  }

  return null;
}

/**
 * Recognizes if a parsed predicate AST can be represented as Visual rows
 * (specs/06-user-interface/condition-workbench/spec.md rule 5).
 * Returns VisualModel or null if the predicate is Formula-only.
 */
export function recognizeVisualModel(ast: PredicateNode): VisualModel | null {
  // Check single row form (rule 6)
  const single = recognizeSingleRow(ast, true);
  if (single) {
    return { join: "and", rows: [single] };
  }

  // Check all AND
  if (ast.kind === "and") {
    const parts = flattenAndChain(ast);
    const rows: VisualRow[] = [];
    for (const part of parts) {
      const row = recognizeSingleRow(part, true);
      if (!row) return null;
      rows.push(row);
    }
    return { join: "and", rows };
  }

  // Check all OR
  if (ast.kind === "or") {
    const parts = flattenOrChain(ast);
    const rows: VisualRow[] = [];
    for (const part of parts) {
      const row = recognizeSingleRow(part, false);
      if (!row) return null;
      rows.push(row);
    }
    return { join: "or", rows };
  }

  // Check XOR with exactly 2 rows
  if (ast.kind === "xor") {
    if (ast.left.kind === "xor" || ast.right.kind === "xor") return null;
    const leftRow = recognizeSingleRow(ast.left, true);
    const rightRow = recognizeSingleRow(ast.right, true);
    if (!leftRow || !rightRow) return null;
    return { join: "xor", rows: [leftRow, rightRow] };
  }

  return null;
}

/**
 * Serializes a Visual row to its canonical predicate text.
 * (specs/06-user-interface/condition-workbench/spec.md rule 6).
 */
export function serializeRowCanonical(row: VisualRow): string {
  const v = `$${row.variable}`;
  switch (row.test) {
    case "is":
      return `${v} == '${escapeString(row.value ?? "")}'`;
    case "is not":
      return `${v} != '${escapeString(row.value ?? "")}'`;
    case "contains":
      return `${v} contains '${escapeString(row.value ?? "")}'`;
    case "does not contain":
      return `not (${v} contains '${escapeString(row.value ?? "")}')`;
    case "is one of": {
      const items = (row.values ?? []).map((x) => `${v} == '${escapeString(x)}'`);
      return `(${items.join(" or ")})`;
    }
    case "is not one of": {
      const items = (row.values ?? []).map((x) => `${v} == '${escapeString(x)}'`);
      return `not (${items.join(" or ")})`;
    }
    case "has a value":
      return v;
    case "is empty":
      return `${v} == ''`;
    case "is missing":
      return `not defined ${v}`;
    case "is present":
      return `defined ${v}`;
  }
}

/**
 * Serializes a VisualModel to canonical predicate text.
 * (specs/06-user-interface/condition-workbench/spec.md rule 6).
 */
export function serializeVisualModel(model: VisualModel): string {
  if (model.rows.length === 0) return "";
  const parts = model.rows.map((row) => serializeRowCanonical(row));
  if (parts.length === 1) return parts[0];
  const joinStr = ` ${model.join} `;
  return parts.join(joinStr);
}

function formatRowSentence(row: VisualRow): string {
  const v = row.variable;
  switch (row.test) {
    case "is":
      return `${v} is "${row.value ?? ""}"`;
    case "is not":
      return `${v} is not "${row.value ?? ""}"`;
    case "contains":
      return `${v} contains "${row.value ?? ""}"`;
    case "does not contain":
      return `${v} does not contain "${row.value ?? ""}"`;
    case "is one of": {
      const items = (row.values ?? []).map((x) => `"${x}"`).join(", ");
      return `${v} is one of ${items}`;
    }
    case "is not one of": {
      const items = (row.values ?? []).map((x) => `"${x}"`).join(", ");
      return `${v} is not one of ${items}`;
    }
    case "has a value":
      return `${v} has a value`;
    case "is empty":
      return `${v} is empty`;
    case "is missing":
      return `${v} is missing`;
    case "is present":
      return `${v} is present`;
  }
}

/**
 * Formats a VisualModel into a plain-language sentence for action cards.
 * (specs/06-user-interface/multiple-actions/spec.md rule 3).
 */
export function formatVisualSentence(model: VisualModel): string {
  if (model.rows.length === 0) return "";
  const rowSentences = model.rows.map(formatRowSentence);
  if (rowSentences.length === 1) return rowSentences[0];

  if (model.join === "xor") {
    if (rowSentences.length === 2) {
      return `${rowSentences[0]}, or ${rowSentences[1]}, but not both`;
    }
    return rowSentences.join(" xor ");
  }

  const joinWord = model.join === "or" ? " or " : " and ";
  return rowSentences.join(joinWord);
}

/**
 * Parses predicate text and recognizes visual model if compatible.
 */
export function predicateToVisualModel(predicate: string): VisualModel | null {
  const trimmed = predicate.trim();
  if (!trimmed) return null;
  const parsed = parsePredicate(trimmed);
  if (!parsed.ok) return null;
  return recognizeVisualModel(parsed.ast);
}
