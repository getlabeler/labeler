import { z } from "./z";
import type { Configuration } from "./configuration";

/**
 * The configuration file envelope that export writes and import reads
 * (specs/05-configuration/import-export/spec.md §2).
 *
 * The envelope fields are checked loosely: import also accepts a bare array or a
 * legacy `labels` key, and each configuration item is validated on its own with
 * `configurationSchema`, so one bad item can be named in the error.
 */
export const CONFIGURATION_FILE_VERSION = "1.0.0";
export const CONFIGURATION_FILE_SCHEMA_URL = "https://getlabeler.com/schemas/v1/config.schema.json";
export const CONFIGURATION_FILE_NAME = "labeler-config.json";
export const CONFIGURATION_FILE_TITLE = "Exported Labeler Rules";

export const configurationFileMetadataSchema = z.object({
  name: z.string().optional(),
  updatedAt: z.string().optional(),
});

export const configurationFileSchema = z.object({
  $schema: z.string().optional(),
  version: z.string().optional(),
  metadata: configurationFileMetadataSchema.optional(),
  /** Raw items; each one is validated separately on import. */
  configurations: z.array(z.unknown()),
});

export type ConfigurationFileMetadata = z.infer<typeof configurationFileMetadataSchema>;

/** The envelope as export writes it: every field is present. */
export interface ConfigurationFile {
  $schema: string;
  version: string;
  metadata: Required<ConfigurationFileMetadata>;
  configurations: Configuration[];
}
