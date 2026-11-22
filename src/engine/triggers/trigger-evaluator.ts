import type { Trigger } from "../../schema/configuration";
import type { PageEvaluationContext } from "../context/page-context";

/**
 * Matches exact or subdomain patterns against the page hostname.
 * Normalizes hostnames (stripping protocols, trailing paths, and port numbers).
 */
export function matchDomainTrigger(
  pattern: string,
  ctx: PageEvaluationContext,
  matchType: "exact" | "subdomain" | "regex" = "exact",
  caseSensitive = false
): boolean {
  if (matchType === "regex") {
    try {
      let regex: RegExp;
      const regexMatch = pattern.match(/^\/(.+)\/([gimsuy]*)$/);
      if (regexMatch) {
        regex = new RegExp(regexMatch[1], regexMatch[2] || (caseSensitive ? "" : "i"));
      } else {
        regex = new RegExp(pattern, caseSensitive ? "" : "i");
      }
      const host = ctx.hostname;
      const hostWithoutWww = host.startsWith("www.") ? host.replace(/^www\./, "") : host;
      const hostWithWww = host.startsWith("www.") ? host : `www.${host}`;
      return regex.test(host) || regex.test(hostWithoutWww) || regex.test(hostWithWww);
    } catch {
      return false;
    }
  }

  const currentHost = caseSensitive ? ctx.hostname : ctx.hostname.toLowerCase();
  let target = caseSensitive ? pattern : pattern.toLowerCase();

  // Strip protocol (http:// or https://)
  target = target.replace(/^https?:\/\//i, "");
  // Strip trailing paths
  target = target.replace(/\/.*$/, "");
  // Strip port if not in currentHost
  if (!currentHost.includes(":")) {
    target = target.replace(/:\d+$/, "");
  }

  if (matchType === "exact") {
    return (
      currentHost === target ||
      currentHost === `www.${target}` ||
      target === `www.${currentHost}` ||
      currentHost.endsWith("." + target)
    );
  }
  if (matchType === "subdomain") {
    return currentHost === target || currentHost.endsWith("." + target);
  }
  return currentHost === target;
}

/**
 * Matches wildcard patterns (e.g. *.acme.test) against the page hostname.
 */
export function matchWildcardTrigger(
  pattern: string,
  ctx: PageEvaluationContext,
  caseSensitive = false
): boolean {
  const escaped = pattern
    .replace(/[.+?^${}()|[\]\\]/g, "\\$&")
    .replace(/\*/g, ".*");
  const regex = new RegExp(`^${escaped}$`, caseSensitive ? "" : "i");
  return regex.test(ctx.hostname);
}

/**
 * Matches regular expressions against the full page URL, pathname, or origin+pathname+search.
 */
export function matchRegexTrigger(
  pattern: string,
  ctx: PageEvaluationContext,
  caseSensitive = false
): boolean {
  try {
    const regex = new RegExp(pattern, caseSensitive ? "" : "i");
    return (
      regex.test(ctx.href || "") ||
      regex.test(ctx.pathname) ||
      regex.test(`${ctx.hostname}${ctx.pathname}${ctx.search}`)
    );
  } catch {
    return false;
  }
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
        return matchWildcardTrigger(rawPattern, ctx, caseSensitive);
      }
      return matchDomainTrigger(rawPattern, ctx, matchType, caseSensitive);
    }
    case "wildcard":
      return matchWildcardTrigger(rawPattern, ctx, caseSensitive);
    case "regex":
      return matchRegexTrigger(rawPattern, ctx, caseSensitive);
    default:
      return false;
  }
}
