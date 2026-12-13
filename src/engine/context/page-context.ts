import type { MetaAttribute } from "../../schema/values";

export type { MetaAttribute };

export type DataSource = "cookie" | "localStorage" | "sessionStorage";

/**
 * Reads one cookie, web storage value or meta element on demand (specs/02-extract/spec.md
 * rule 6, key-scoped access). Implementations never list storage keys, never build a map
 * of all cookies and never list all meta elements. A read never throws: blocked or missing
 * values are `null`.
 */
export interface PageDataReader {
  cookie(name: string): string | null;
  localStorage(key: string): string | null;
  sessionStorage(key: string): string | null;
  /** The `content` of the first `<meta name="<key>">` in the document head (specs/02-extract/meta-tag). */
  metaName(key: string): string | null;
  /** The `content` of the first `<meta property="<key>">` in the document head. */
  metaProperty(key: string): string | null;
  /**
   * The page's own title (specs/02-extract/title/spec.md): never Labeler's tab label.
   * Null when the page has no title or an empty one. A page has one title, so there is no key.
   */
  title(): string | null;
}

/** The single watched key of the `title` kind (a page has one title). */
export const PAGE_TITLE_KEY = "document.title";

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
  /** `content` values by `name` attribute. */
  metaName?: Record<string, string>;
  /** `content` values by `property` attribute. */
  metaProperty?: Record<string, string>;
  /** The page's own title. */
  title?: string;
}

const own = (rec: Record<string, string> | undefined, key: string): string | null =>
  rec && Object.prototype.hasOwnProperty.call(rec, key) ? rec[key] : null;

/** Builds a reader from plain records. With no records, every read gives null. */
export function recordPageData(records: PageDataRecords = {}): PageDataReader {
  return {
    cookie: (name) => own(records.cookies, name),
    localStorage: (key) => own(records.localStorage, key),
    sessionStorage: (key) => own(records.sessionStorage, key),
    metaName: (key) => own(records.metaName, key),
    metaProperty: (key) => own(records.metaProperty, key),
    title: () => titleValue(records.title),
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

/** The part of the document head that a meta read uses. */
export type MetaHead = Pick<ParentNode, "querySelectorAll">;

/**
 * Finds the `content` of the first `<meta>` in `head` whose `attribute` is exactly `key`
 * (specs/02-extract/meta-tag/spec.md). The key is a literal value: it is escaped before it
 * goes into the selector, and each candidate is compared again with `===`, so the result
 * is exact and case-sensitive whatever the selector engine does with case. Only elements
 * that match the key are visited; the other meta elements are never listed.
 * Returns null when no element matches or the first match has no `content` attribute.
 */
export function findMetaContent(
  head: MetaHead | null | undefined,
  attribute: MetaAttribute,
  key: string,
  escape: (value: string) => string = cssEscape
): string | null {
  if (!head || !key) return null;
  const candidates = head.querySelectorAll(`meta[${attribute}="${escape(key)}"]`);
  for (const el of Array.from(candidates)) {
    if (el.getAttribute(attribute) === key) return el.getAttribute("content");
  }
  return null;
}

/** `CSS.escape`, with a fallback for runtimes that do not have it (unit tests). */
function cssEscape(value: string): string {
  if (typeof CSS !== "undefined" && typeof CSS.escape === "function") return CSS.escape(value);
  let out = "";
  for (const ch of value) {
    const code = ch.codePointAt(0) ?? 0;
    // Control characters, quote and backslash become hex escapes; the space ends the escape.
    out += code < 0x20 || code === 0x7f || ch === '"' || ch === "\\" ? `\\${code.toString(16)} ` : ch;
  }
  return out;
}

/** The browser objects that the live reader uses. Injected so tests can spy on them. */
export interface PageDataSources {
  cookieString(): string;
  localStorage(): Pick<Storage, "getItem"> | null | undefined;
  sessionStorage(): Pick<Storage, "getItem"> | null | undefined;
  /** The document head for meta reads. Missing means "no meta elements". */
  head?(): MetaHead | null | undefined;
  /** The page's own title, or null for no title. Missing means "no title". */
  title?(): string | null;
}

/**
 * The title as `document.title` returns it: ASCII whitespace stripped at the ends and collapsed
 * inside (tab, LF, FF, CR, space). Other spaces such as U+00A0 stay part of the title.
 */
export function normalizeTitle(title: string): string {
  return title.replace(/[\t\n\f\r ]+/g, " ").replace(/^ | $/g, "");
}

/** A normalized title, or null when it is empty (specs/02-extract/title/spec.md rule 3). */
export function titleValue(title: string | null | undefined): string | null {
  if (typeof title !== "string") return null;
  const normalized = normalizeTitle(title);
  return normalized === "" ? null : normalized;
}

export const browserSources: PageDataSources = {
  cookieString: () => (typeof document !== "undefined" ? document.cookie : ""),
  localStorage: () => (typeof window !== "undefined" ? window.localStorage : null),
  sessionStorage: () => (typeof window !== "undefined" ? window.sessionStorage : null),
  head: () => (typeof document !== "undefined" ? document.head : null),
  // Without the tab manager (tests, previews) the document title is the page's title.
  title: () => (typeof document !== "undefined" ? titleValue(document.title) : null),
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
    metaName: new Map(),
    metaProperty: new Map(),
    title: new Map(),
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
    metaName: (key) => read("metaName", key, () => findMetaContent(sources.head?.(), "name", key)),
    metaProperty: (key) => read("metaProperty", key, () => findMetaContent(sources.head?.(), "property", key)),
    title: () => read("title", PAGE_TITLE_KEY, () => titleValue(sources.title?.())),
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
