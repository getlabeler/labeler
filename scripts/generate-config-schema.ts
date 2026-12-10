/**
 * Generates schemas/v1/config.schema.json from the extension's Zod schemas.
 * Pass a path argument to write to a different destination.
 */
import fs from "node:fs";
import path from "node:path";
import { serializeConfigJsonSchema } from "../src/schema/json-schema";

const root = path.resolve(import.meta.dir, "..");
const defaultOut = path.join(root, "schemas", "v1", "config.schema.json");
const outPath = process.argv[2] ? path.resolve(process.argv[2]) : defaultOut;

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, serializeConfigJsonSchema(), "utf8");
console.log(`Wrote ${path.relative(process.cwd(), outPath) || outPath}`);
