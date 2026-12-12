export {
  SCHEMA_VERSION,
  LIBRARY_KEY,
  VALIDATED_COPY_KEY,
  VALIDATED_COPY_VERSION,
  BADGE_CORNERS,
  isBadgeCorner,
  BANNER_POSITIONS,
  BANNER_POSITION_MODES,
  BORDER_STYLES,
  TAB_MODES,
  REGEX_TARGETS,
  DOMAIN_PARTS,
  URL_PARTS,
  META_ATTRIBUTES,
  SPLIT_SIDES,
  VARIABLE_NAME_RE,
  TEMPLATE_TOKEN_RE,
  findDuplicateRegexFlag,
  isEnabled,
  TRIGGER_DEFAULTS,
  EXTRACTION_DEFAULTS,
  TRANSFORMATION_DEFAULTS,
  ACTION_DEFAULTS,
} from "./values";

export type {
  BadgeCorner,
  BannerPosition,
  BannerPositionMode,
  BorderStyle,
  TabMode,
  RegexTarget,
  DomainPart,
  UrlPart,
  MetaAttribute,
  SplitSide,
} from "./values";

export {
  configurationSchema,
  triggerSchema,
  extractionSchema,
  regexCaptureSchema,
  captureGroupSchema,
  transformationSchema,
  transformationsSchema,
  actionSchema,
  variableNameSchema,
  newConfigurationId,
} from "./configuration";

export type {
  Configuration,
  Trigger,
  Extraction,
  RegexCapture,
  CaptureGroup,
  Transformation,
  TransformationOperation,
  Action,
} from "./configuration";

export {
  configurationFileSchema,
  configurationFileMetadataSchema,
  libraryDocumentSchema,
  CONFIGURATION_FILE_SCHEMA_URL,
  CONFIGURATION_FILE_NAME,
  CONFIGURATION_FILE_TITLE,
} from "./configuration-file";

export type {
  ConfigurationFile,
  ConfigurationFileMetadata,
  LibraryDocument,
} from "./configuration-file";

export {
  validateConfiguration,
  validateBundle,
  validateConfigurationFile,
} from "./validate";

export type {
  ValidationSeverity,
  ValidationIssue,
  ValidationResult,
} from "./validate";

export {
  NEWER_SCHEMA_VERSION_ERROR,
  rawItemId,
  checkSchemaVersion,
  parseConfigurationItem,
  validateItems,
  parseStoredLibrary,
  parseConfigurationFile,
  isSingleConfigurationObject,
  parseSingleConfiguration,
} from "./parse";

export type {
  RejectedConfiguration,
  ParseItemResult,
  StoredLibraryEntry,
  StoredLibraryParseResult,
  ParseConfigurationFileResult,
  ParseSingleConfigurationResult,
} from "./parse";
