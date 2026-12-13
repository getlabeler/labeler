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

  test("emits strict v1 envelope, discriminated unions, and non-blank string patterns", () => {
    const schema = buildConfigJsonSchema() as Record<string, any>;

    expect(schema.$schema).toBe("https://json-schema.org/draft/2020-12/schema");
    expect(schema.$id).toBe(CONFIGURATION_FILE_SCHEMA_URL);
    expect(schema.additionalProperties).toBe(false);
    expect(schema.required).toEqual(["schemaVersion", "configurations"]);
    expect(schema.properties.schemaVersion).toMatchObject({ type: "number", const: 1 });
    expect(schema.properties.metadata.additionalProperties).toBe(false);
    expect(schema.properties.metadata.properties.updatedAt.anyOf).toHaveLength(2);

    const configItem = schema.properties.configurations.items;
    expect(configItem.additionalProperties).toBe(false);
    expect(configItem.required).toEqual(["id", "name", "triggers"]);
    expect(configItem.properties.id).toEqual({ type: "string", pattern: "\\S" });
    expect(configItem.properties.name).toEqual({ type: "string", pattern: "\\S" });
    expect(configItem.properties.triggers.minItems).toBe(1);
    expect(configItem.properties.triggers.items.oneOf).toHaveLength(2);
    expect(configItem.properties.extractions.items.oneOf).toHaveLength(9);
    expect(configItem.properties.transformations.items.oneOf).toHaveLength(14);
    expect(configItem.properties.actions.items.oneOf).toHaveLength(5);

    const metaVariant = configItem.properties.extractions.items.oneOf.find(
      (v: any) => v.properties?.type?.const === "meta"
    );
    expect(metaVariant.properties.attribute).toEqual({ type: "string", enum: ["name", "property"] });
    expect(metaVariant.properties.jsonPath).toEqual({ type: "string", pattern: "\\S" });
    expect(metaVariant.properties.capture.additionalProperties).toBe(false);
    expect(metaVariant.properties.capture.properties.group.anyOf[0]).toMatchObject({ type: "integer", minimum: 0 });
    expect(metaVariant.properties.capture.properties.group.anyOf[1]).toEqual({
      type: "string",
      pattern: "^[A-Za-z0-9_]+$",
    });
  });
});
