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

  return true;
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
  const activeBanners: ResolvedBanner[] = [];

  for (const config of configs) {
    const isConfig = (config as Configuration).triggers !== undefined;
    const isMatch = isConfig
      ? evaluateConfiguration(config as Configuration, ctx)
      : evaluateLabel(config as Label, ctx);

    if (isMatch) {
      const conf = config as Configuration;
      let evalCtx = ctx;
      if (conf.extractions && conf.extractions.length > 0) {
        const extracted = executeExtractions(conf.extractions, ctx);
        evalCtx = {
          ...ctx,
          variables: {
            ...(ctx.variables || {}),
            ...extracted,
          },
        };
      }

      // 1. Process modern Configuration actions
      if (conf.actions && conf.actions.length > 0) {
        for (const action of conf.actions) {
          const resolved = resolveActionToBanner(action, conf, evalCtx);
          if (resolved) {
            activeBanners.push(resolved);
          }
        }
      }

      // 2. Process legacy uiLabels banners
      if ((config as Label).uiLabels?.banners) {
        for (const banner of (config as Label).uiLabels.banners) {
          activeBanners.push({
            banner,
            text: resolveBannerText(banner.content, evalCtx),
            labelName: config.name,
          });
        }
      }

      // Evaluation Precedence: First Match Wins! Stop processing lower priority configs.
      break;
    }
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
  const activeTabActions: ResolvedTabAction[] = [];

  for (const config of configs) {
    const isConfig = (config as Configuration).triggers !== undefined;
    const isMatch = isConfig
      ? evaluateConfiguration(config as Configuration, ctx)
      : evaluateLabel(config as Label, ctx);

    if (isMatch) {
      const conf = config as Configuration;
      let evalCtx = ctx;
      if (conf.extractions && conf.extractions.length > 0) {
        const extracted = executeExtractions(conf.extractions, ctx);
        evalCtx = {
          ...ctx,
          variables: {
            ...(ctx.variables || {}),
            ...extracted,
          },
        };
      }

      // 1. Check modern configuration actions
      if (conf.actions && conf.actions.length > 0) {
        for (const action of conf.actions) {
          if (action.type === "tab" || action.type === "tab_title") {
            const rawText = action.text || action.content || conf.name;
            const resolvedText = interpolateString(rawText, evalCtx);
            activeTabActions.push({
              text: resolvedText,
              color: action.color,
              mode: (action.mode as "prefix" | "suffix" | "replace") || "replace",
              groupTab: Boolean(action.groupTab),
              labelName: conf.name,
            });
          }
        }
      }

      // 2. Check legacy uiLabels browser_tab
      if ((config as Label).uiLabels?.banners) {
        for (const banner of (config as Label).uiLabels.banners) {
          if (banner.type === "browser_tab") {
            activeTabActions.push({
              text: resolveBannerText(banner.content, evalCtx),
              color: banner.color,
              mode: "prefix",
              labelName: config.name,
            });
          }
        }
      }

      // First matching configuration wins
      break;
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
