import type { Label } from "../../schema/labeler-rules";
import type { Configuration } from "../../schema/configuration";
import type { PageEvaluationContext } from "../context/page-context";
import { evaluateLabel } from "../rules/rule-evaluator";
import { evaluateTrigger } from "../triggers/trigger-evaluator";
import {
  resolveActionToBanner,
  resolveBannerText,
  type ResolvedBanner,
} from "../actions/banner-resolver";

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
      // 1. Process modern Configuration actions
      const conf = config as Configuration;
      if (conf.actions && conf.actions.length > 0) {
        for (const action of conf.actions) {
          const resolved = resolveActionToBanner(action, conf, ctx);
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
            text: resolveBannerText(banner.content, ctx),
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
