/**
 * Main entry point and backwards-compatible facade for the Labeler evaluation engine.
 * Modular implementations reside in:
 *  - src/engine/context/
 *  - src/engine/rules/
 *  - src/engine/triggers/
 *  - src/engine/actions/
 *  - src/engine/pipeline/
 */

export {
  getCurrentPageContext,
  extractValue,
  createPageDataReader,
  recordPageData,
  type PageEvaluationContext,
  type PageDataReader,
  type PageDataKind,
  type CachingPageDataReader,
} from "./context";

export {
  compareValues,
  evaluateRule,
  evaluateLabel,
} from "./rules";

export {
  evaluateTrigger,
  matchDomainTrigger,
  matchWildcardTrigger,
  matchRegexTrigger,
} from "./triggers";

export {
  resolveBannerText,
  interpolateString,
  resolveActionToBanner,
  type ResolvedBanner,
} from "./actions";

export {
  evaluateConfiguration,
  findWinningConfiguration,
  getConfigurationStatuses,
  type ConfigurationStatus,
  type ConfigurationStatusEntry,
  resolveTabActions,
  urlContextFromUrl,
  type UrlEvaluationContext,
  getActiveBanners,
  getActiveTabAction,
  getActiveTabActions,
  type ResolvedTabAction,
  referencedKeys,
  watchedKeys,
  hasNoKeys,
  type ReferencedKeys,
} from "./pipeline";
