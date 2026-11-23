// Context
export {
  getCurrentPageContext,
  extractValue,
  type PageEvaluationContext,
} from "./context";

// Rules & Comparisons
export {
  compareValues,
  evaluateRule,
  evaluateLabel,
} from "./rules";

// Triggers
export {
  evaluateTrigger,
  matchDomainTrigger,
  matchWildcardTrigger,
  matchRegexTrigger,
} from "./triggers";

// Actions
export {
  resolveBannerText,
  interpolateString,
  resolveActionToBanner,
  type ResolvedBanner,
} from "./actions";

// Pipeline Execution
export {
  executeExtractions,
  extractDomainVariable,
  deconstructDomain,
  extractHostname,
  type DomainComponents,
  type DomainSourceVariable,
  type DomainExtractionConfig,
} from "./extractions";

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
