import { z } from "./z";
import type { Configuration } from "./configuration";
import { SCHEMA_VERSION } from "./values";

/**
 * The canonical v1 configuration file envelope that export writes and import/share read
 * (specs/05-configuration/import-export/spec.md §2).
 *
 * `configurations` holds raw items here so import can validate each item independently
 * and report per-item errors. `json-schema.ts` extends this with `z.array(configurationSchema)`
 * to emit the complete published JSON Schema.
 */
export const CONFIGURATION_FILE_SCHEMA_URL = "https://getlabeler.com/schemas/v1/config.schema.json";
export const CONFIGURATION_FILE_NAME = "labeler-config.json";
export const CONFIGURATION_FILE_TITLE = "Exported Labeler Rules";

export const configurationFileMetadataSchema = z.strictObject({
  name: z.string().optional(),
  description: z.string().optional(),
  author: z.string().optional(),
  updatedAt: z.union([z.iso.datetime({ offset: true }), z.iso.date()]).optional(),
});

export const configurationFileSchema = z.strictObject({
  $schema: z.string().optional(),
  schemaVersion: z.literal(SCHEMA_VERSION),
  metadata: configurationFileMetadataSchema.optional(),
  /** Raw items; each one is validated separately on import. */
  configurations: z.array(z.unknown()),
});

/** Local storage `"library"` envelope (`{ schemaVersion: 1, configurations }`). */
export const libraryDocumentSchema = z.strictObject({
  schemaVersion: z.literal(SCHEMA_VERSION),
  configurations: z.array(z.unknown()),
});

export type ConfigurationFileMetadata = z.infer<typeof configurationFileMetadataSchema>;

export interface ConfigurationFile {
  $schema?: string;
  schemaVersion: typeof SCHEMA_VERSION;
  metadata?: ConfigurationFileMetadata;
  configurations: Configuration[];
}

export interface LibraryDocument {
  schemaVersion: typeof SCHEMA_VERSION;
  configurations: Configuration[];
}
