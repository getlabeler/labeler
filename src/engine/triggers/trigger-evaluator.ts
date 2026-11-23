import type { Trigger } from "../../schema/configuration";
import type { PageEvaluationContext } from "../context/page-context";
import { compilePattern, parseSlashPattern, type CompiledPattern } from "../regex";

const warned = new Set<string>();

/** Compiles a user pattern. A rejected pattern is logged once and yields undefined (it never matches). */
function compileOrWarn(pattern: string, flags: string): CompiledPattern | undefined {
  const result = compilePattern(pattern, flags);
  if (result.ok) return result.matcher;
  const key = `${flags}/${pattern}`;
  if (!warned.has(key)) {
    if (warned.size > 200) warned.clear();
    warned.add(key);
    console.warn(`[Labeler] trigger: rejected pattern "${pattern}": ${result.reason}`);
  }
  return undefined;
}

interface HostPort {
  /** Hostname without IPv6 brackets or port. */
  host: string;
  /** Explicit port, "*" (wildcard patterns only), or "" when none was given. */
  port: string;
}

const IPV4_RE = /^\d{1,3}(\.\d{1,3}){3}$/;

/** True for IPv4/IPv6 literals. IP hosts have no subdomains and no www variants. */
export function isIpLiteral(host: string): boolean {
  return IPV4_RE.test(host) || host.includes(":");
}

/**
 * Splits a pattern or page host into host and port. Accepts an optional
 * protocol and path, bracketed IPv6 ("[::1]:3000"), bare IPv6 ("::1", never
 * read as having a port) and "host:port".
 */
export function parseHostPort(value: string): HostPort {
  let v = value.trim().replace(/^[a-z][a-z0-9+.-]*:\/\//i, "");
  v = v.replace(/[/?#].*$/, "");

  if (v.startsWith("[")) {
    const close = v.indexOf("]");
    if (close !== -1) {
      const portMatch = v.slice(close + 1).match(/^:(\d+|\*)$/);
      return { host: v.slice(1, close), port: portMatch ? portMatch[1] : "" };
    }
  }

  if ((v.match(/:/g) || []).length === 1) {
    const idx = v.indexOf(":");
    const port = v.slice(idx + 1);
    if (/^(\d+|\*)$/.test(port)) {
      return { host: v.slice(0, idx), port };
    }
  }
  return { host: v, port: "" };
}

/** Effective page port: ctx.port, a port embedded in hostname, else the protocol default. */
function effectivePagePort(ctx: PageEvaluationContext, page: HostPort): string {
  const explicit = ctx.port || page.port;
  if (explicit) return explicit;
  const proto = (ctx.href || "").match(/^([a-z][a-z0-9+.-]*):/i)?.[1]?.toLowerCase();
  if (proto === "https" || proto === "wss") return "443";
  if (proto === "http" || proto === "ws") return "80";
  return "";
}

/** Ports are ignored unless the pattern names one (spec 01.1); "*" matches any port. */
function portMatches(patternPort: string, ctx: PageEvaluationContext, page: HostPort): boolean {
  if (!patternPort || patternPort === "*") return true;
  return effectivePagePort(ctx, page) === patternPort;
}

/**
 * Matches exact or subdomain patterns against the page hostname.
 * Normalizes patterns (stripping protocols and trailing paths). Ports are ignored
 * unless included in the pattern. IP literals only match an equal address.
 */
export function matchDomainTrigger(
  pattern: string,
  ctx: PageEvaluationContext,
  matchType: "exact" | "subdomain" | "regex" = "exact",
  caseSensitive = false
): boolean {
  const page = parseHostPort(ctx.hostname);
  const pageIsIp = isIpLiteral(page.host);

  if (matchType === "regex") {
    const slash = parseSlashPattern(pattern);
    const regex = slash
      ? compileOrWarn(slash.pattern, slash.flags || (caseSensitive ? "" : "i"))
      : compileOrWarn(pattern, caseSensitive ? "" : "i");
    if (!regex) return false;
    const host = ctx.hostname;
    if (pageIsIp) return regex.test(host);
    const hostWithoutWww = host.startsWith("www.") ? host.replace(/^www\./, "") : host;
    const hostWithWww = host.startsWith("www.") ? host : `www.${host}`;
    return regex.test(host) || regex.test(hostWithoutWww) || regex.test(hostWithWww);
  }

  const parsed = parseHostPort(pattern);
  if (!parsed.host) return false;
  if (!portMatches(parsed.port, ctx, page)) return false;

  // IP literals: only an equal address matches (no subdomains, no www variants).
  if (pageIsIp || isIpLiteral(parsed.host)) {
    return page.host.toLowerCase() === parsed.host.toLowerCase();
  }

  const currentHost = caseSensitive ? page.host : page.host.toLowerCase();
  const target = caseSensitive ? parsed.host : parsed.host.toLowerCase();

  if (matchType === "subdomain") {
    return currentHost === target || currentHost.endsWith("." + target);
  }
  // exact: the same host or its www./bare variant, never other subdomains.
  return (
    currentHost === target ||
    currentHost === `www.${target}` ||
    target === `www.${currentHost}`
  );
}

/**
 * Matches wildcard patterns (e.g. *.acme.test, 10.0.0.*, localhost:*) against the
 * page hostname, and against the page port when the pattern includes one. With
 * `includeApex`, a leading `*.` also matches the apex host itself (`*.acme.test`
 * matches `acme.test`).
 */
export function matchWildcardTrigger(
  pattern: string,
  ctx: PageEvaluationContext,
  caseSensitive = false,
  includeApex = false
): boolean {
  const parsed = parseHostPort(pattern);
  const page = parseHostPort(ctx.hostname);
  if (!portMatches(parsed.port, ctx, page)) return false;
  // IP hosts have no subdomains and no apex, so includeApex never applies to them.
  if (includeApex && parsed.host.startsWith("*.") && !isIpLiteral(page.host)) {
    const apex = parsed.host.slice(2);
    if (!isIpLiteral(apex)) {
      const host = caseSensitive ? page.host : page.host.toLowerCase();
      if (host === (caseSensitive ? apex : apex.toLowerCase())) return true;
    }
  }
  const escaped = parsed.host
    .replace(/[.+?^${}()|[\]\\]/g, "\\$&")
    .replace(/\*/g, ".*");
  const regex = new RegExp(`^${escaped}$`, caseSensitive ? "" : "i");
  return regex.test(page.host);
}

/**
 * Matches regular expressions against the full page URL, pathname, or origin+pathname+search.
 */
export function matchRegexTrigger(
  pattern: string,
  ctx: PageEvaluationContext,
  caseSensitive = false
): boolean {
  const regex = compileOrWarn(pattern, caseSensitive ? "" : "i");
  if (!regex) return false;
  return (
    regex.test(ctx.href || "") ||
    regex.test(ctx.pathname) ||
    regex.test(`${ctx.hostname}${ctx.pathname}${ctx.search}`)
  );
}

/**
 * Evaluates a single Trigger (domain, wildcard, regex).
 */
export function evaluateTrigger(
  trigger: Trigger,
  ctx: PageEvaluationContext
): boolean {
  const rawPattern = (trigger.pattern || trigger.match || "").trim();
  if (!rawPattern) return false;

  const caseSensitive = trigger.caseSensitive ?? false;

  switch (trigger.type) {
    case "domain": {
      const matchType = trigger.matchType || "exact";
      if (matchType !== "regex" && rawPattern.includes("*")) {
        return matchWildcardTrigger(rawPattern, ctx, caseSensitive, trigger.includeApex ?? false);
      }
      return matchDomainTrigger(rawPattern, ctx, matchType, caseSensitive);
    }
    case "wildcard":
      return matchWildcardTrigger(rawPattern, ctx, caseSensitive, trigger.includeApex ?? false);
    case "regex":
      return matchRegexTrigger(rawPattern, ctx, caseSensitive);
    default:
      return false;
  }
}
