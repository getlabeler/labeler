import type { DataSource } from "../../schema/labeler-rules";

export interface PageEvaluationContext {
  hostname: string;
  /** Page port as exposed by window.location.port ("" = protocol default). Optional for backwards compatibility. */
  port?: string;
  pathname: string;
  search: string;
  href?: string;
  cookies: Record<string, string>;
  localStorage: Record<string, string>;
  sessionStorage: Record<string, string>;
  variables?: Record<string, string | undefined>;
}

/**
 * Captures current page context from browser globals.
 */
export function getCurrentPageContext(): PageEvaluationContext {
  const cookies: Record<string, string> = {};
  try {
    if (typeof document !== "undefined" && document.cookie) {
      document.cookie.split(";").forEach((pair) => {
        const [key, ...rest] = pair.trim().split("=");
        if (key) cookies[key] = rest.join("=");
      });
    }
  } catch {
    // Ignore restricted cookie access
  }

  const local: Record<string, string> = {};
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      for (let i = 0; i < window.localStorage.length; i++) {
        const k = window.localStorage.key(i);
        if (k) local[k] = window.localStorage.getItem(k) ?? "";
      }
    }
  } catch {
    // Ignore restricted localStorage access
  }

  const session: Record<string, string> = {};
  try {
    if (typeof window !== "undefined" && window.sessionStorage) {
      for (let i = 0; i < window.sessionStorage.length; i++) {
        const k = window.sessionStorage.key(i);
        if (k) session[k] = window.sessionStorage.getItem(k) ?? "";
      }
    }
  } catch {
    // Ignore restricted sessionStorage access
  }

  return {
    hostname: typeof window !== "undefined" ? window.location.hostname : "",
    port: typeof window !== "undefined" ? window.location.port : "",
    pathname: typeof window !== "undefined" ? window.location.pathname : "",
    search: typeof window !== "undefined" ? window.location.search : "",
    href: typeof window !== "undefined" ? window.location.href : "",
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
