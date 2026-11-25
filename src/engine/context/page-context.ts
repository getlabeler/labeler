import type { DataSource } from "../../schema/labeler-rules";

/**
 * Reads one cookie or web storage value on demand (specs/02-extract/spec.md rule 6,
 * key-scoped access). Implementations never list storage keys and never build a map
 * of all cookies. A read never throws: blocked or missing values are `null`.
 */
export interface PageDataReader {
  cookie(name: string): string | null;
  localStorage(key: string): string | null;
  sessionStorage(key: string): string | null;
}

/** The page data kinds that a reader serves (the watched-key kinds of live values). */
export type PageDataKind = keyof PageDataReader;

export interface PageEvaluationContext {
  hostname: string;
  /** Page port as exposed by window.location.port ("" = protocol default). Optional for backwards compatibility. */
  port?: string;
  pathname: string;
  search: string;
  href?: string;
  /** Cookie and web storage reader. Missing means "no cookies and no storage" (URL-only contexts). */
  data?: PageDataReader;
  variables?: Record<string, string | undefined>;
}

/** Plain records for a fixed context (tests, background worker, preview). */
export interface PageDataRecords {
  cookies?: Record<string, string>;
  localStorage?: Record<string, string>;
  sessionStorage?: Record<string, string>;
}

const own = (rec: Record<string, string> | undefined, key: string): string | null =>
  rec && Object.prototype.hasOwnProperty.call(rec, key) ? rec[key] : null;

/** Builds a reader from plain records. With no records, every read gives null. */
export function recordPageData(records: PageDataRecords = {}): PageDataReader {
  return {
    cookie: (name) => own(records.cookies, name),
    localStorage: (key) => own(records.localStorage, key),
    sessionStorage: (key) => own(records.sessionStorage, key),
  };
}

/**
 * Finds one cookie in a `document.cookie` string. The whole string has to be read, but
 * only the requested value is kept. When the name appears more than once, the last
 * occurrence wins (the same result as the earlier full map).
 */
export function findCookie(cookieString: string, name: string): string | null {
  let found: string | null = null;
  for (const pair of cookieString.split(";")) {
    const trimmed = pair.trim();
    const eq = trimmed.indexOf("=");
    const k = eq === -1 ? trimmed : trimmed.slice(0, eq);
    if (k && k === name) found = eq === -1 ? "" : trimmed.slice(eq + 1);
  }
  return found;
}

/** The browser objects that the live reader uses. Injected so tests can spy on them. */
export interface PageDataSources {
  cookieString(): string;
  localStorage(): Pick<Storage, "getItem"> | null | undefined;
  sessionStorage(): Pick<Storage, "getItem"> | null | undefined;
}

const browserSources: PageDataSources = {
  cookieString: () => (typeof document !== "undefined" ? document.cookie : ""),
  localStorage: () => (typeof window !== "undefined" ? window.localStorage : null),
  sessionStorage: () => (typeof window !== "undefined" ? window.sessionStorage : null),
};

/** A reader whose cache can be inspected (used to set the baseline of live values). */
export interface CachingPageDataReader extends PageDataReader {
  /** The value that this reader returned for a key, or undefined when the key was not read. */
  cached(kind: PageDataKind, key: string): string | null | undefined;
}

/**
 * Reads cookies and web storage from the page, one key at a time. Each value is cached
 * in this reader, so a key used by several configurations is read once. Create a new
 * reader for each evaluation, so the cache never lives longer than one evaluation.
 */
export function createPageDataReader(sources: PageDataSources = browserSources): CachingPageDataReader {
  const cache: Record<PageDataKind, Map<string, string | null>> = {
    cookie: new Map(),
    localStorage: new Map(),
    sessionStorage: new Map(),
  };
  const read = (kind: PageDataKind, key: string, fetch: () => string | null): string | null => {
    const c = cache[kind];
    if (c.has(key)) return c.get(key) ?? null;
    let value: string | null;
    try {
      value = fetch();
    } catch {
      // Blocked storage or cookies (sandboxed frame, privacy settings): treat as missing.
      value = null;
    }
    c.set(key, value);
    return value;
  };
  return {
    cookie: (name) => read("cookie", name, () => findCookie(sources.cookieString() || "", name)),
    localStorage: (key) => read("localStorage", key, () => sources.localStorage()?.getItem(key) ?? null),
    sessionStorage: (key) => read("sessionStorage", key, () => sources.sessionStorage()?.getItem(key) ?? null),
    cached: (kind, key) => (cache[kind].has(key) ? cache[kind].get(key) ?? null : undefined),
  };
}

/**
 * Captures the current page URL and a fresh on-demand reader for cookies and web storage.
 * Nothing is read from cookies or storage here.
 */
export function getCurrentPageContext(
  sources: PageDataSources = browserSources
): PageEvaluationContext & { data: CachingPageDataReader } {
  const loc = typeof window !== "undefined" ? window.location : undefined;
  return {
    hostname: loc?.hostname ?? "",
    port: loc?.port ?? "",
    pathname: loc?.pathname ?? "",
    search: loc?.search ?? "",
    href: loc?.href ?? "",
    data: createPageDataReader(sources),
  };
}

/**
 * Extracts a value from the evaluation context for a given data source and accessor.
 * This is the only place that reads cookies and web storage from a context.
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
      return ctx.data?.cookie(accessor) ?? null;
    case "localStorage":
      return ctx.data?.localStorage(accessor) ?? null;
    case "sessionStorage":
      return ctx.data?.sessionStorage(accessor) ?? null;
    default:
      return null;
  }
}
