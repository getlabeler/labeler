import type {
  Label,
  Rule,
  Banner,
  BannerContent,
  DataSource,
} from "../schema/labeler-rules";

export interface PageEvaluationContext {
  hostname: string;
  pathname: string;
  search: string;
  cookies: Record<string, string>;
  localStorage: Record<string, string>;
  sessionStorage: Record<string, string>;
}

/**
 * Captures current page context from browser globals.
 */
export function getCurrentPageContext(): PageEvaluationContext {
  const cookies: Record<string, string> = {};
  if (typeof document !== "undefined" && document.cookie) {
    document.cookie.split(";").forEach((pair) => {
      const [key, ...rest] = pair.trim().split("=");
      if (key) cookies[key] = rest.join("=");
    });
  }

  const local: Record<string, string> = {};
  if (typeof window !== "undefined" && window.localStorage) {
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k) local[k] = window.localStorage.getItem(k) ?? "";
    }
  }

  const session: Record<string, string> = {};
  if (typeof window !== "undefined" && window.sessionStorage) {
    for (let i = 0; i < window.sessionStorage.length; i++) {
      const k = window.sessionStorage.key(i);
      if (k) session[k] = window.sessionStorage.getItem(k) ?? "";
    }
  }

  return {
    hostname: typeof window !== "undefined" ? window.location.hostname : "",
    pathname: typeof window !== "undefined" ? window.location.pathname : "",
    search: typeof window !== "undefined" ? window.location.search : "",
    cookies,
    localStorage: local,
    sessionStorage: session,
  };
}

/**
 * Extracts a value from the evaluation context for a given data source and accessor.
 */
export function extractValue(
  source: DataSource,
  accessor: string,
  ctx: PageEvaluationContext
): string | null {
  switch (source) {
    case "hostname":
      return ctx.hostname;
    case "path":
      return ctx.pathname;
    case "query": {
      const params = new URLSearchParams(ctx.search);
      return params.get(accessor);
    }
    case "cookie":
      return ctx.cookies[accessor] ?? null;
    case "localStorage":
      return ctx.localStorage[accessor] ?? null;
    case "sessionStorage":
      return ctx.sessionStorage[accessor] ?? null;
    default:
      return null;
  }
}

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

/**
 * Evaluates whether a single rule passes against the context.
 */
export function evaluateRule(rule: Rule, ctx: PageEvaluationContext): boolean {
  const actualValue = extractValue(rule.dataSource, rule.accessor, ctx);
  return compareValues(actualValue, rule.operator, rule.value);
}

/**
 * Evaluates all rules within a label.
 */
export function evaluateLabel(label: Label, ctx: PageEvaluationContext): boolean {
  if (!label.isActive) return false;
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

/**
 * Resolves dynamic banner text using safe template interpolation.
 */
export function resolveBannerText(
  content: BannerContent,
  ctx: PageEvaluationContext
): string {
  switch (content.type) {
    case "static":
      return content.text;
    case "accessor": {
      const [source, ...rest] = content.path.split(".");
      const key = rest.join(".");
      return extractValue(source as DataSource, key, ctx) ?? "";
    }
    case "template": {
      // Replaces {{hostname}}, {{path}}, {{cookie.key}}, {{localStorage.key}}
      return content.template.replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (_, match) => {
        if (match === "hostname") return ctx.hostname;
        if (match === "path") return ctx.pathname;
        const [src, ...restKey] = match.split(".");
        const k = restKey.join(".");
        return extractValue(src as DataSource, k, ctx) ?? "";
      });
    }
    case "javascript":
      // Fallback for deprecated javascript content type: render expression string safely
      return `[Expr: ${content.expression}]`;
    default:
      return "";
  }
}

export interface ResolvedBanner {
  banner: Banner;
  text: string;
  labelName: string;
}

/**
 * Evaluates a list of labels against a context and returns all active banners with resolved text.
 */
export function getActiveBanners(
  labels: Label[],
  ctx: PageEvaluationContext
): ResolvedBanner[] {
  const activeBanners: ResolvedBanner[] = [];

  for (const label of labels) {
    if (evaluateLabel(label, ctx)) {
      for (const banner of label.uiLabels.banners) {
        activeBanners.push({
          banner,
          text: resolveBannerText(banner.content, ctx),
          labelName: label.name,
        });
      }
    }
  }

  return activeBanners;
}
