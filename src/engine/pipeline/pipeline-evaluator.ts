import type { Configuration } from "../../schema/configuration";
import { ACTION_DEFAULTS, isEnabled, type TabMode } from "../../schema/values";
import type { PageEvaluationContext } from "../context/page-context";
import { evaluateTrigger } from "../triggers/trigger-evaluator";
import {
  resolveActionToBanner,
  interpolateString,
  type ResolvedBanner,
} from "../actions/banner-resolver";
import { withResolvedVariables } from "./variable-resolution";
import { actionPredicatePasses } from "../predicates";

export interface ResolvedTabAction {
  text: string;
  color?: string;
  mode: TabMode;
  groupTab: boolean;
  labelName: string;
}

/**
 * Evaluates whether a configuration matches the current page context.
 */
export function evaluateConfiguration(
  config: Configuration,
  ctx: PageEvaluationContext
): boolean {
  if (!isEnabled(config)) {
    return false;
  }

  // 1:m triggers use OR evaluation (any match succeeds)
  if (config.triggers && config.triggers.length > 0) {
    return config.triggers.some((t) => evaluateTrigger(t, ctx));
  }

  // Triggers are 1:m (specs/spec.md, specs/01-trigger/spec.md): a configuration
  // with no triggers has nothing that can evaluate to true, so it never matches.
  return false;
}

/** How one configuration relates to a page, before First-Match-Wins is applied. */
export type ConfigurationMatch = "disabled" | "match" | "no-match";

/** True when the user switched the configuration off (`enabled: false`). */
export function isConfigurationDisabled(config: Configuration): boolean {
  return !isEnabled(config);
}

/**
 * The single per-configuration matching decision. findWinningConfiguration (content
 * script, background worker) and getConfigurationStatuses (side panel) both use it,
 * so they cannot disagree. Predicates and actions have no effect here.
 */
export function classifyConfiguration(
  config: Configuration,
  ctx: PageEvaluationContext
): ConfigurationMatch {
  if (!isEnabled(config)) return "disabled";
  return evaluateConfiguration(config, ctx) ? "match" : "no-match";
}

/**
 * The URL data that is enough to decide which configuration wins. The background
 * worker has only the tab URL, so the cookie and web storage reader is optional here.
 */
export type UrlEvaluationContext = Pick<PageEvaluationContext, "hostname" | "pathname" | "search"> &
  Partial<PageEvaluationContext>;

/** Protocols of pages that the content script runs on and that can be evaluated. */
const EVALUABLE_PROTOCOLS = new Set(["http:", "https:", "file:"]);

/**
 * Builds a page context from a URL only (no cookies or web storage).
 * Returns null when the URL cannot be parsed or is not an evaluable web page
 * (for example chrome://, chrome-extension://, about: or view-source: URLs).
 */
export function urlContextFromUrl(url: string): PageEvaluationContext | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (!EVALUABLE_PROTOCOLS.has(u.protocol)) return null;
  return {
    href: u.href,
    hostname: u.hostname,
    port: u.port,
    pathname: u.pathname,
    search: u.search,
  };
}

/**
 * Returns the configuration that wins under First-Match-Wins (specs/spec.md
 * "Evaluation Precedence"): the first configuration in array order that is enabled
 * and whose triggers match (OR), or null when none matches. This is the only place
 * that selects the winner; the content script and the background worker both use it.
 */
export function findWinningConfiguration<T extends Configuration>(
  configs: readonly T[],
  ctx: UrlEvaluationContext
): T | null {
  for (const config of configs) {
    if (classifyConfiguration(config, ctx) === "match") return config;
  }
  return null;
}

/**
 * Evaluates a list of configurations against a context.
 * Enforces First-Match-Wins precedence: the first matching configuration in the list
 * executes its actions and stops further evaluation.
 */
export function getActiveBanners(
  configs: readonly Configuration[],
  ctx: PageEvaluationContext
): ResolvedBanner[] {
  const winner = findWinningConfiguration(configs, ctx);
  if (!winner) return [];

  const evalCtx = withResolvedVariables(winner, ctx);
  const activeBanners: ResolvedBanner[] = [];

  for (const action of winner.actions ?? []) {
    if (!isEnabled(action)) continue;
    if (!actionPredicatePasses(action.predicate, winner, evalCtx.variables)) continue;
    const resolved = resolveActionToBanner(action, winner, evalCtx);
    if (resolved) {
      activeBanners.push(resolved);
    }
  }

  return activeBanners;
}

/**
 * Resolves the active tab actions from matching configurations in configured array order.
 * Enforces First-Match-Wins precedence across configurations.
 */
export function getActiveTabActions(
  configs: readonly Configuration[],
  ctx: PageEvaluationContext
): ResolvedTabAction[] {
  const winner = findWinningConfiguration(configs, ctx);
  return winner ? resolveTabActions(winner, ctx) : [];
}

/**
 * Resolves the tab actions of one configuration (normally the winner from
 * findWinningConfiguration), in action order.
 */
export function resolveTabActions(
  config: Configuration,
  ctx: UrlEvaluationContext
): ResolvedTabAction[] {
  const evalCtx = withResolvedVariables(config, ctx);
  const activeTabActions: ResolvedTabAction[] = [];
  const tabDefaults = ACTION_DEFAULTS["browser-tab"];

  for (const action of config.actions ?? []) {
    if (!isEnabled(action)) continue;
    if (action.type === "browser-tab") {
      if (!actionPredicatePasses(action.predicate, config, evalCtx.variables)) continue;
      activeTabActions.push({
        text: interpolateString(action.text, evalCtx),
        color: action.color,
        mode: action.mode ?? tabDefaults.mode,
        groupTab: action.groupTab ?? tabDefaults.groupTab,
        labelName: config.name,
      });
    }
  }

  return activeTabActions;
}

/**
 * Resolves the active tab action (if any) from matching configurations.
 * Enforces First-Match-Wins precedence.
 */
export function getActiveTabAction(
  configs: readonly Configuration[],
  ctx: PageEvaluationContext
): ResolvedTabAction | null {
  const actions = getActiveTabActions(configs, ctx);
  return actions.length > 0 ? actions[0] : null;
}
