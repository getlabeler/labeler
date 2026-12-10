import { describe, expect, test } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { CONFIGURATION_FILE_SCHEMA_URL } from "./configuration-file";
import { buildConfigJsonSchema, serializeConfigJsonSchema } from "./json-schema";

const COMMITTED_SCHEMA_PATH = path.resolve(import.meta.dir, "../../schemas/v1/config.schema.json");

describe("published configuration JSON Schema", () => {
  test("committed schemas/v1/config.schema.json matches the Zod schemas (run `bun run schema` to update)", () => {
    expect(fs.existsSync(COMMITTED_SCHEMA_PATH)).toBe(true);
    const committed = fs.readFileSync(COMMITTED_SCHEMA_PATH, "utf8");
    const generated = serializeConfigJsonSchema();
    expect(committed).toBe(generated);
  });

  test("includes the published $id and generic extraction metaAttribute property", () => {
    const schema = buildConfigJsonSchema() as {
      $schema?: string;
      $id?: string;
      properties?: {
        configurations?: {
          items?: {
            properties?: {
              extractions?: {
                items?: {
                  anyOf?: Array<{ properties?: Record<string, unknown> }>;
                };
              };
            };
          };
        };
      };
    };

    expect(schema.$schema).toBe("https://json-schema.org/draft/2020-12/schema");
    expect(schema.$id).toBe(CONFIGURATION_FILE_SCHEMA_URL);

    const genericExtraction = schema.properties?.configurations?.items?.properties?.extractions?.items?.anyOf?.[1];
    expect(genericExtraction?.properties?.metaAttribute).toEqual({ type: "string" });
    expect(genericExtraction?.properties?.captureIndex).toMatchObject({ type: "integer", minimum: 0 });
    expect(genericExtraction?.properties?.captureName).toEqual({ type: "string", pattern: "^[A-Za-z0-9_]+$" });
  });
});
