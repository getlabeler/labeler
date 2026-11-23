import type { Label } from "../../schema/labeler-rules";
import type { Configuration } from "../../schema/configuration";
import type { PageEvaluationContext } from "../context/page-context";
import { evaluateLabel } from "../rules/rule-evaluator";
import { evaluateTrigger } from "../triggers/trigger-evaluator";
import {
  resolveActionToBanner,
  resolveBannerText,
  interpolateString,
  type ResolvedBanner,
} from "../actions/banner-resolver";
import { executeExtractions } from "../extractions";

export interface ResolvedTabAction {
  text: string;
  color?: string;
  mode?: "prefix" | "suffix" | "replace";
  groupTab?: boolean;
  labelName: string;
}

/**
 * Evaluates whether a configuration matches the current page context.
 */
export function evaluateConfiguration(
  config: Configuration,
  ctx: PageEvaluationContext
): boolean {
  if (config.isActive === false || config.enabled === false) {
    return false;
  }

  // 1:m triggers use OR evaluation (any match succeeds)
  if (config.triggers && config.triggers.length > 0) {
    return config.triggers.some((t) => evaluateTrigger(t, ctx));
  }

  // Backwards compatibility for legacy rules
  if (config.rules && config.rules.length > 0) {
    return evaluateLabel(config as unknown as Label, ctx);
  }

  // Triggers are 1:m (specs/spec.md, specs/01-trigger/spec.md): a configuration
  // with no triggers has nothing that can evaluate to true, so it never matches.
  return false;
}

/**
 * Decides whether an item is a legacy `labeler_rules` Label rather than a pipeline
 * Configuration. Items normalized through `configurationSchema` get `triggers: []`
 * by default, so the presence of a `triggers` key cannot tell the two apart.
 * A legacy Label has `rules`/`uiLabels` and none of the pipeline-only content
 * (non-empty triggers/actions/extractions/transformations, or an `enabled` flag).
 */
export function isLegacyLabel(item: Configuration | Label): boolean {
  const c = item as Partial<Configuration>;
  const hasItems = (arr: unknown) => Array.isArray(arr) && arr.length > 0;
  if (
    hasItems(c.triggers) ||
    hasItems(c.actions) ||
    hasItems(c.extractions) ||
    hasItems(c.transformations) ||
    c.enabled !== undefined
  ) {
    return false;
  }
  return Array.isArray(c.rules) || c.uiLabels !== undefined;
}

/** How one configuration relates to a page, before First-Match-Wins is applied. */
export type ConfigurationMatch = "disabled" | "match" | "no-match";

/** True when the user switched the configuration off (`isActive: false`, or legacy `enabled: false`). */
export function isConfigurationDisabled(config: Configuration | Label): boolean {
  const c = config as Partial<Configuration>;
  return c.isActive === false || c.enabled === false;
}

/**
 * The single per-configuration matching decision. findWinningConfiguration (content
 * script, background worker) and getConfigurationStatuses (side panel) both use it,
 * so they cannot disagree. Predicates and actions have no effect here.
 */
export function classifyConfiguration(
  config: Configuration | Label,
  ctx: PageEvaluationContext
): ConfigurationMatch {
  if (isConfigurationDisabled(config)) return "disabled";
  const matches = isLegacyLabel(config)
    ? evaluateLabel(config as Label, ctx)
    : evaluateConfiguration(config as Configuration, ctx);
  return matches ? "match" : "no-match";
}

/**
 * The URL data that is enough to decide which configuration wins. The background
 * worker has only the tab URL, so cookies and web storage are optional here.
 */
export type UrlEvaluationContext = Pick<PageEvaluationContext, "hostname" | "pathname" | "search"> &
  Partial<PageEvaluationContext>;

/** Fills the page-only fields (cookies, localStorage, sessionStorage) with empty values. */
function toPageContext(ctx: UrlEvaluationContext): PageEvaluationContext {
  return {
    ...ctx,
    cookies: ctx.cookies ?? {},
    localStorage: ctx.localStorage ?? {},
    sessionStorage: ctx.sessionStorage ?? {},
  };
}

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
  return toPageContext({
    href: u.href,
    hostname: u.hostname,
    port: u.port,
    pathname: u.pathname,
    search: u.search,
  });
}

/**
 * Returns the configuration that wins under First-Match-Wins (specs/spec.md
 * "Evaluation Precedence"): the first configuration in array order that is active
 * and whose triggers match (OR), or null when none matches. Legacy `rules`-based
 * labels are evaluated as before. This is the only place that selects the winner;
 * the content script and the background worker both use it.
 */
export function findWinningConfiguration<T extends Configuration | Label>(
  configs: readonly T[],
  ctx: UrlEvaluationContext
): T | null {
  const pageCtx = toPageContext(ctx);
  for (const config of configs) {
    if (classifyConfiguration(config, pageCtx) === "match") return config;
  }
  return null;
}

/** Adds the configuration's extracted variables to the context. */
function withExtractions(conf: Configuration, ctx: PageEvaluationContext): PageEvaluationContext {
  if (!conf.extractions || conf.extractions.length === 0) return ctx;
  const extracted = executeExtractions(conf.extractions, ctx);
  return {
    ...ctx,
    variables: {
      ...(ctx.variables || {}),
      ...extracted,
    },
  };
}

/**
 * Evaluates a list of configurations/labels against a context.
 * Enforces First-Match-Wins precedence: the first matching configuration in the list
 * executes its actions and stops further evaluation.
 */
export function getActiveBanners(
  configs: (Configuration | Label)[],
  ctx: PageEvaluationContext
): ResolvedBanner[] {
  const winner = findWinningConfiguration(configs, ctx);
  if (!winner) return [];

  const conf = winner as Configuration;
  const evalCtx = withExtractions(conf, ctx);
  const activeBanners: ResolvedBanner[] = [];

  // 1. Process modern Configuration actions
  for (const action of conf.actions ?? []) {
    const resolved = resolveActionToBanner(action, conf, evalCtx);
    if (resolved) {
      activeBanners.push(resolved);
    }
  }

  // 2. Process legacy uiLabels banners
  for (const banner of (winner as Label).uiLabels?.banners ?? []) {
    activeBanners.push({
      banner,
      text: resolveBannerText(banner.content, evalCtx),
      labelName: winner.name,
    });
  }

  return activeBanners;
}

/**
 * Resolves the active tab actions from matching configurations in configured array order.
 * Enforces First-Match-Wins precedence across configurations.
 */
export function getActiveTabActions(
  configs: (Configuration | Label)[],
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
  config: Configuration | Label,
  ctx: UrlEvaluationContext
): ResolvedTabAction[] {
  const conf = config as Configuration;
  const evalCtx = withExtractions(conf, toPageContext(ctx));
  const activeTabActions: ResolvedTabAction[] = [];

  // 1. Check modern configuration actions
  for (const action of conf.actions ?? []) {
    if (action.type === "tab" || action.type === "tab_title") {
      const rawText = action.text || action.content || conf.name;
      activeTabActions.push({
        text: interpolateString(rawText, evalCtx),
        color: action.color,
        mode: (action.mode as "prefix" | "suffix" | "replace") || "replace",
        groupTab: Boolean(action.groupTab),
        labelName: conf.name,
      });
    }
  }

  // 2. Check legacy uiLabels browser_tab
  for (const banner of (config as Label).uiLabels?.banners ?? []) {
    if (banner.type === "browser_tab") {
      activeTabActions.push({
        text: resolveBannerText(banner.content, evalCtx),
        color: banner.color,
        mode: "prefix",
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
  configs: (Configuration | Label)[],
  ctx: PageEvaluationContext
): ResolvedTabAction | null {
  const actions = getActiveTabActions(configs, ctx);
  return actions.length > 0 ? actions[0] : null;
}
