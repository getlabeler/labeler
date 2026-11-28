/**
 * Action predicates (specs/04-action/predicates/spec.md).
 *
 * Grammar (lowest to highest precedence):
 *   expr       := xorExpr ("or" xorExpr)*
 *   xorExpr    := andExpr ("xor" andExpr)*
 *   andExpr    := unary ("and" unary)*
 *   unary      := "not" unary | primary
 *   primary    := "(" expr ")" | "defined" VAR | operand (("==" | "!=" | "contains") operand)?
 *   operand    := VAR | STRING
 * `not` applies to the whole comparison that follows it, so `not $V == 'x'` means
 * `not ($V == 'x')`. A comparison operand can only be a variable or a string, so this
 * is the only meaningful reading of the precedence list in the spec.
 *
 * A variable that holds undefined is a normal operand: it is equal to no string.
 */

export type PredicateNode =
  | { kind: "or" | "xor" | "and"; left: PredicateNode; right: PredicateNode }
  | { kind: "not"; operand: PredicateNode }
  | { kind: "defined"; name: string }
  | { kind: "truthy"; operand: Operand }
  | { kind: "compare"; op: "==" | "!=" | "contains"; left: Operand; right: Operand };

export type Operand = { kind: "var"; name: string } | { kind: "string"; value: string };

export interface ErrorSpan {
  start: number;
  end: number;
}

export interface VariableOccurrence {
  name: string;
  start: number;
  end: number;
}

export type ParseResult =
  | {
      ok: true;
      ast: PredicateNode;
      variables: string[];
      variableOccurrences: VariableOccurrence[];
    }
  | { ok: false; error: string; position: number; start: number; end: number };

export type Token =
  | { type: "var"; value: string; pos: number; end: number }
  | { type: "string"; value: string; pos: number; end: number }
  | { type: "op"; value: "==" | "!=" | "(" | ")"; pos: number; end: number }
  | { type: "word"; value: string; pos: number; end: number }
  | { type: "end"; pos: number; end: number };

export class PredicateSyntaxError extends Error {
  readonly position: number;
  readonly start: number;
  readonly end: number;
  constructor(message: string, start: number, end: number) {
    super(message);
    this.position = start;
    this.start = start;
    this.end = end;
  }
}

const KEYWORDS = new Set(["and", "or", "xor", "not", "defined", "contains"]);

function tokenize(src: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === "(" || ch === ")") {
      tokens.push({ type: "op", value: ch, pos: i, end: i + 1 });
      i++;
      continue;
    }
    if (ch === "=" || ch === "!") {
      if (src[i + 1] === "=") {
        tokens.push({ type: "op", value: (ch + "=") as "==" | "!=", pos: i, end: i + 2 });
        i += 2;
        continue;
      }
      if (ch === "=") {
        throw new PredicateSyntaxError("Use == to compare. A single = is not allowed.", i, i + 1);
      }
      throw new PredicateSyntaxError("Use != to compare. A single ! is not allowed.", i, i + 1);
    }
    if (ch === "'" || ch === '"') {
      const start = i;
      let value = "";
      i++;
      while (i < src.length && src[i] !== ch) {
        if (src[i] === "\\" && i + 1 < src.length) {
          value += src[i + 1];
          i += 2;
        } else {
          value += src[i++];
        }
      }
      if (i >= src.length) throw new PredicateSyntaxError("Unclosed string. Add a closing quote.", start, src.length);
      i++;
      tokens.push({ type: "string", value, pos: start, end: i });
      continue;
    }
    if (ch === "$") {
      const m = /^\$([a-zA-Z][a-zA-Z0-9_]*)/.exec(src.slice(i));
      if (!m) throw new PredicateSyntaxError("A variable must be $ followed by a name.", i, i + 1);
      tokens.push({ type: "var", value: m[1], pos: i, end: i + m[0].length });
      i += m[0].length;
      continue;
    }
    const word = /^[a-zA-Z]+/.exec(src.slice(i));
    if (word) {
      const lower = word[0].toLowerCase();
      if (!KEYWORDS.has(lower)) {
        throw new PredicateSyntaxError(
          "Put text in quotes, for example 'prod'.",
          i,
          i + word[0].length
        );
      }
      tokens.push({ type: "word", value: lower, pos: i, end: i + word[0].length });
      i += word[0].length;
      continue;
    }
    throw new PredicateSyntaxError(`Unexpected character "${ch}".`, i, i + 1);
  }
  tokens.push({ type: "end", pos: src.length, end: src.length });
  return tokens;
}

class Parser {
  private i = 0;
  private readonly tokens: Token[];
  private readonly sourceLength: number;
  readonly variables = new Set<string>();
  readonly variableOccurrences: VariableOccurrence[] = [];
  constructor(tokens: Token[], sourceLength: number) {
    this.tokens = tokens;
    this.sourceLength = sourceLength;
  }

  private peek(): Token {
    return this.tokens[this.i];
  }
  private next(): Token {
    return this.tokens[this.i++];
  }
  private isWord(value: string): boolean {
    const t = this.peek();
    return t.type === "word" && t.value === value;
  }

  parse(): PredicateNode {
    const ast = this.expr();
    const t = this.peek();
    if (t.type !== "end") throw new PredicateSyntaxError("Unexpected text after the end of the expression.", t.pos, t.end);
    return ast;
  }

  private binary(kind: "or" | "xor" | "and", sub: () => PredicateNode): PredicateNode {
    let left = sub();
    while (this.isWord(kind)) {
      this.next();
      left = { kind, left, right: sub() };
    }
    return left;
  }

  private expr(): PredicateNode {
    return this.binary("or", () => this.binary("xor", () => this.binary("and", () => this.unary())));
  }

  private unary(): PredicateNode {
    if (this.isWord("not")) {
      this.next();
      return { kind: "not", operand: this.unary() };
    }
    return this.primary();
  }

  private primary(): PredicateNode {
    const t = this.peek();
    if (t.type === "op" && t.value === "(") {
      this.next();
      const inner = this.expr();
      const close = this.next();
      if (close.type !== "op" || close.value !== ")") {
        const isEnd = close.type === "end";
        throw new PredicateSyntaxError(
          'A ")" is missing.',
          isEnd ? this.sourceLength : close.pos,
          isEnd ? this.sourceLength : close.end
        );
      }
      return inner;
    }
    if (this.isWord("defined")) {
      this.next();
      const v = this.next();
      if (v.type !== "var") throw new PredicateSyntaxError("defined must be followed by a variable, for example defined $ENV.", v.pos, v.end);
      this.variables.add(v.value);
      this.variableOccurrences.push({ name: v.value, start: v.pos, end: v.end });
      return { kind: "defined", name: v.value };
    }
    const left = this.operand();
    const op = this.peek();
    if (op.type === "op" && (op.value === "==" || op.value === "!=")) {
      this.next();
      return { kind: "compare", op: op.value, left, right: this.operand() };
    }
    if (op.type === "word" && op.value === "contains") {
      this.next();
      return { kind: "compare", op: "contains", left, right: this.operand() };
    }
    return { kind: "truthy", operand: left };
  }

  private operand(): Operand {
    const t = this.next();
    if (t.type === "var") {
      this.variables.add(t.value);
      this.variableOccurrences.push({ name: t.value, start: t.pos, end: t.end });
      return { kind: "var", name: t.value };
    }
    if (t.type === "string") return { kind: "string", value: t.value };
    if (t.type === "end") throw new PredicateSyntaxError("The expression ends too early.", t.pos, t.end);
    throw new PredicateSyntaxError("Expected a variable or a quoted string.", t.pos, t.end);
  }
}

/** Parses a predicate. Never throws: a syntax error is returned with its position. */
export function parsePredicate(source: string): ParseResult {
  try {
    const parser = new Parser(tokenize(source), source.length);
    const ast = parser.parse();
    return {
      ok: true,
      ast,
      variables: [...parser.variables],
      variableOccurrences: parser.variableOccurrences,
    };
  } catch (err) {
    if (err instanceof PredicateSyntaxError) {
      return {
        ok: false,
        error: err.message,
        position: err.position,
        start: err.start,
        end: err.end,
      };
    }
    return { ok: false, error: String(err), position: 0, start: 0, end: 0 };
  }
}

export type Variables = Record<string, string | undefined>;

/** Reads an own string property only, so names such as `toString` never read Object.prototype. */
function readVariable(vars: Variables, name: string): string | undefined {
  if (!Object.prototype.hasOwnProperty.call(vars, name)) return undefined;
  const value = vars[name];
  return typeof value === "string" ? value : undefined;
}

function operandValue(op: Operand, vars: Variables): string | undefined {
  return op.kind === "string" ? op.value : readVariable(vars, op.name);
}

/** Evaluates a parsed predicate. A missing (undefined) value is equal to no string. */
export function evaluatePredicateAst(node: PredicateNode, vars: Variables): boolean {
  switch (node.kind) {
    case "or":
      return evaluatePredicateAst(node.left, vars) || evaluatePredicateAst(node.right, vars);
    case "xor":
      return evaluatePredicateAst(node.left, vars) !== evaluatePredicateAst(node.right, vars);
    case "and":
      return evaluatePredicateAst(node.left, vars) && evaluatePredicateAst(node.right, vars);
    case "not":
      return !evaluatePredicateAst(node.operand, vars);
    case "defined":
      return readVariable(vars, node.name) !== undefined;
    case "truthy": {
      const v = operandValue(node.operand, vars);
      return v !== undefined && v !== "";
    }
    case "compare": {
      const a = operandValue(node.left, vars);
      const b = operandValue(node.right, vars);
      if (node.op === "contains") return a !== undefined && b !== undefined && a.includes(b);
      const equal = a !== undefined && b !== undefined && a === b;
      return node.op === "==" ? equal : !equal;
    }
  }
}

/** Variables in the predicate that are not in `declared`. */
export function undeclaredVariables(parsed: { variables: string[] }, declared: ReadonlySet<string>): string[] {
  return parsed.variables.filter((name) => !declared.has(name));
}
