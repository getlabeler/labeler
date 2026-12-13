import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import {
  actionSchema,
  extractionSchema,
  transformationSchema,
  triggerSchema,
} from "./configuration";
import {
  isSingleConfigurationObject,
  parseConfigurationFile,
  parseSingleConfiguration,
} from "./parse";
import { z } from "./z";

const REPO_ROOT = resolve(import.meta.dir, "../..");
const SPECS_DIR = join(REPO_ROOT, "specs");

interface JsonFenceBlock {
  file: string;
  line: number;
  raw: string;
  scenario: string | null;
}

function listMarkdownFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...listMarkdownFiles(full));
    } else if (entry.isFile() && entry.name.endsWith(".md")) {
      out.push(full);
    }
  }
  return out.sort();
}

function extractJsonBlocks(filePath: string): JsonFenceBlock[] {
  const content = readFileSync(filePath, "utf8");
  const lines = content.split(/\r?\n/);
  const blocks: JsonFenceBlock[] = [];
  const relFile = relative(REPO_ROOT, filePath).replaceAll("\\", "/");

  let inFence = false;
  let fenceLang = "";
  let fenceStart = 0;
  let buf: string[] = [];
  let currentScenario: string | null = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!inFence) {
      const scenarioMatch = line.match(/^\s*Scenario(?:\s+Outline)?:\s*(.+?)\s*$/);
      if (scenarioMatch) {
        currentScenario = scenarioMatch[1];
      } else if (/^#+\s/.test(line)) {
        currentScenario = null;
      }

      const openMatch = line.match(/^```(\w*)\s*$/);
      if (openMatch) {
        inFence = true;
        fenceLang = openMatch[1].toLowerCase();
        fenceStart = i + 1;
        buf = [];
      }
    } else if (/^```\s*$/.test(line)) {
      if (fenceLang === "json") {
        blocks.push({
          file: relFile,
          line: fenceStart,
          raw: buf.join("\n"),
          scenario: currentScenario,
        });
      }
      inFence = false;
    } else {
      buf.push(line);
    }
  }

  return blocks;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function shouldSkipBlock(block: JsonFenceBlock, parsed: unknown): boolean {
  // Skip explicitly negative Gherkin examples (e.g. "Scenario: Reject ...").
  if (block.scenario && /^reject\b/i.test(block.scenario)) {
    return true;
  }
  // Skip planned non-v1 sync settings snippets.
  if (block.file.startsWith("specs/05-configuration/git-integration/")) {
    return true;
  }
  if (isPlainObject(parsed)) {
    // Planned sync config snippet or extension-internal IPC messages (tab-context protocol).
    if ("sync" in parsed && Object.keys(parsed).length === 1) {
      return true;
    }
    if ("requestId" in parsed && "type" in parsed) {
      return true;
    }
  }
  return false;
}

function validateStageSnippet(parsed: unknown): string | null {
  if (Array.isArray(parsed)) {
    const res = z.array(transformationSchema).safeParse(parsed);
    return res.success ? null : res.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
  }
  if (!isPlainObject(parsed)) {
    return "Expected a JSON object or transformation array";
  }

  const keys = Object.keys(parsed);
  if (keys.length === 1 && keys[0] === "triggers") {
    const res = z.array(triggerSchema).safeParse(parsed.triggers);
    return res.success ? null : res.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
  }
  if (keys.length === 1 && keys[0] === "extractions") {
    const res = z.array(extractionSchema).safeParse(parsed.extractions);
    return res.success ? null : res.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
  }
  if (keys.length === 1 && keys[0] === "transformations") {
    const res = z.array(transformationSchema).safeParse(parsed.transformations);
    return res.success ? null : res.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
  }
  if (keys.length === 1 && keys[0] === "actions") {
    const res = z.array(actionSchema).safeParse(parsed.actions);
    return res.success ? null : res.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
  }
  if ("operation" in parsed) {
    const res = transformationSchema.safeParse(parsed);
    return res.success ? null : res.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
  }
  if ("type" in parsed) {
    const res = actionSchema.safeParse(parsed);
    return res.success ? null : res.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
  }

  return `Unrecognized JSON snippet shape with keys: ${keys.join(", ")}`;
}

describe("spec markdown JSON examples conform to Schema v1", () => {
  test("every fenced ```json example in specs/**/*.md validates with zero errors", () => {
    const files = listMarkdownFiles(SPECS_DIR);
    const errors: string[] = [];
    let fileDocsChecked = 0;
    let singleConfigsChecked = 0;
    let stageSnippetsChecked = 0;

    for (const file of files) {
      for (const block of extractJsonBlocks(file)) {
        const loc = `${block.file}:${block.line}`;
        let parsed: unknown;
        try {
          parsed = JSON.parse(block.raw);
        } catch (err) {
          errors.push(`${loc}: invalid JSON (${err instanceof Error ? err.message : String(err)})`);
          continue;
        }

        if (shouldSkipBlock(block, parsed)) {
          continue;
        }

        if (isPlainObject(parsed) && ("schemaVersion" in parsed || "configurations" in parsed)) {
          fileDocsChecked++;
          const res = parseConfigurationFile(parsed);
          if (!res.ok) {
            errors.push(`${loc}: ${res.error}${res.details.length ? ` (${res.details.join("; ")})` : ""}`);
          }
        } else if (isSingleConfigurationObject(parsed)) {
          singleConfigsChecked++;
          const res = parseSingleConfiguration(parsed);
          if (!res.ok) {
            errors.push(`${loc}: ${res.error}${res.details.length ? ` (${res.details.join("; ")})` : ""}`);
          }
        } else {
          stageSnippetsChecked++;
          const snippetError = validateStageSnippet(parsed);
          if (snippetError) {
            errors.push(`${loc}: ${snippetError}`);
          }
        }
      }
    }

    expect(errors).toEqual([]);
    expect(fileDocsChecked).toBeGreaterThanOrEqual(8);
    expect(singleConfigsChecked).toBeGreaterThanOrEqual(2);
    expect(stageSnippetsChecked).toBeGreaterThanOrEqual(30);
  });

  test("README.md JSON examples validate as canonical v1 configuration documents", () => {
    const blocks = extractJsonBlocks(join(REPO_ROOT, "README.md"));
    expect(blocks.length).toBeGreaterThanOrEqual(1);

    for (const block of blocks) {
      const parsed: unknown = JSON.parse(block.raw);
      const res = parseConfigurationFile(parsed);
      expect(res.ok).toBe(true);
      if (res.ok) {
        expect(res.warnings).toEqual([]);
      }
    }
  });
});
