/**
 * Main entry point for the Labeler evaluation engine.
 * Modular implementations reside in:
 *  - src/engine/context/
 *  - src/engine/triggers/
 *  - src/engine/extractions/
 *  - src/engine/transforms/
 *  - src/engine/actions/
 *  - src/engine/pipeline/
 */

export {
  getCurrentPageContext,
  extractValue,
  createPageDataReader,
  recordPageData,
  browserSources,
  type PageEvaluationContext,
  type PageDataReader,
  type PageDataKind,
  type CachingPageDataReader,
} from "./context";

export {
  evaluateTrigger,
  matchHostTrigger,
  matchRegexTrigger,
} from "./triggers";

export {
  interpolateString,
  resolveActionToBanner,
  resolveBannerPositionMode,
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
