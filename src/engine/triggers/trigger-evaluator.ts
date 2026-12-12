import type { Trigger } from "../../schema/configuration";
import { TRIGGER_DEFAULTS, type RegexTarget } from "../../schema/values";
import type { PageEvaluationContext } from "../context/page-context";
import { compilePattern, type CompiledPattern } from "../regex";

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
 * Matches a v1 `host` trigger against the page hostname (and port when included).
 * Always case-insensitive:
 * - Wildcard `*` globs match anywhere in the host (e.g. `*.example.com`, `pr-*.preview.io`, `10.0.0.*`).
 * - Exact host without `*` and with `includeSubdomains: false` treats `www.` as equivalent
 *   (never for IP literals).
 * - `includeSubdomains: true` matches the apex host and any subdomain (never for IP literals).
 */
export function matchHostTrigger(
  pattern: string,
  ctx: PageEvaluationContext,
  includeSubdomains: boolean = TRIGGER_DEFAULTS.includeSubdomains
): boolean {
  const parsed = parseHostPort(pattern);
  const page = parseHostPort(ctx.hostname);
  if (!parsed.host) return false;
  if (!portMatches(parsed.port, ctx, page)) return false;

  const pageHost = page.host.toLowerCase();
  const targetHost = parsed.host.toLowerCase();

  if (targetHost.includes("*")) {
    const escaped = targetHost
      .replace(/[.+?^${}()|[\]\\]/g, "\\$&")
      .replace(/\*/g, ".*");
    if (new RegExp(`^${escaped}$`, "i").test(pageHost)) return true;
    if (includeSubdomains && !isIpLiteral(pageHost) && !targetHost.startsWith("*.")) {
      return new RegExp(`^.+\\.${escaped}$`, "i").test(pageHost);
    }
    return false;
  }

  // IP literals: only an equal address matches (no subdomains, no www variants).
  if (isIpLiteral(pageHost) || isIpLiteral(targetHost)) {
    return pageHost === targetHost;
  }

  if (includeSubdomains) {
    return pageHost === targetHost || pageHost.endsWith(`.${targetHost}`);
  }

  // Exact match: the same host or its www./bare variant, never other subdomains.
  return (
    pageHost === targetHost ||
    pageHost === `www.${targetHost}` ||
    targetHost === `www.${pageHost}`
  );
}

/**
 * Matches a v1 `regex` trigger against the exact URL component selected by `target`
 * (`"url"` -> href, `"host"` -> hostname, `"path"` -> pathname).
 */
export function matchRegexTrigger(
  pattern: string,
  ctx: PageEvaluationContext,
  target: RegexTarget = TRIGGER_DEFAULTS.regexTarget,
  caseSensitive: boolean = TRIGGER_DEFAULTS.caseSensitive
): boolean {
  const regex = compileOrWarn(pattern, caseSensitive ? "" : "i");
  if (!regex) return false;
  let subject: string;
  switch (target) {
    case "url":
      subject = ctx.href || "";
      break;
    case "host":
      subject = ctx.hostname;
      break;
    case "path":
      subject = ctx.pathname;
      break;
    default:
      return false;
  }
  return regex.test(subject);
}

/**
 * Evaluates a single v1 Trigger (`"host"` | `"regex"`).
 */
export function evaluateTrigger(
  trigger: Trigger,
  ctx: PageEvaluationContext
): boolean {
  const rawPattern = (trigger.pattern || "").trim();
  if (!rawPattern) return false;

  switch (trigger.type) {
    case "host":
      return matchHostTrigger(
        rawPattern,
        ctx,
        trigger.includeSubdomains ?? TRIGGER_DEFAULTS.includeSubdomains
      );
    case "regex":
      return matchRegexTrigger(
        rawPattern,
        ctx,
        trigger.target ?? TRIGGER_DEFAULTS.regexTarget,
        trigger.caseSensitive ?? TRIGGER_DEFAULTS.caseSensitive
      );
    default:
      return false;
  }
}
