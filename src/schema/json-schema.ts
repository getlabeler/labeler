import { z } from "./z";
import { configurationSchema } from "./configuration";
import { CONFIGURATION_FILE_SCHEMA_URL, configurationFileSchema } from "./configuration-file";
import { SCHEMA_VERSION } from "./values";

export const CONFIG_JSON_SCHEMA_TITLE = "Labeler configuration file";

const configFileDocumentSchema = configurationFileSchema.extend({
  configurations: z.array(configurationSchema),
});

/**
 * Generates the official JSON Schema (Draft 2020-12) for exported/imported
 * configuration files from the extension's Zod schemas.
 *
 * Uses `io: "input"` so optional fields stay optional in authored JSON and
 * schemas align 1:1 with Layer 1 Zod validation.
 */
export function buildConfigJsonSchema(): Record<string, unknown> {
  const { $schema, ...rest } = z.toJSONSchema(configFileDocumentSchema, { io: "input" });
  return {
    $schema,
    $id: CONFIGURATION_FILE_SCHEMA_URL,
    title: CONFIG_JSON_SCHEMA_TITLE,
    description: `Configuration file that Labeler exports and imports (schemaVersion ${SCHEMA_VERSION}). Generated from the extension's Zod schemas.`,
    ...rest,
  };
}

export function serializeConfigJsonSchema(): string {
  return `${JSON.stringify(buildConfigJsonSchema(), null, 2)}\n`;
}
