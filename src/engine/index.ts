// Context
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

// Triggers
export {
  evaluateTrigger,
  matchHostTrigger,
  matchRegexTrigger,
} from "./triggers";

// Actions
export {
  interpolateString,
  resolveActionToBanner,
  resolveBannerPositionMode,
  type ResolvedBanner,
} from "./actions";

// Extractions
export {
  executeExtractions,
  extractDomainPart,
  extractSubdomain,
  deconstructDomain,
  extractHostname,
  type DomainComponents,
  type DomainPart,
} from "./extractions";

// Pipeline Execution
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
} from "./pipeline";
