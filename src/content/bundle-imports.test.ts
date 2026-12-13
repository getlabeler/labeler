import { describe, expect, it } from "bun:test";
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

/**
 * content.js loads on every page (content-script/task-02). This guard fails when a runtime
 * import from the content script reaches zod, the earlier `psl` package or storage.ts, which
 * would bring the schema library back into every page. Type-only imports are erased and allowed.
 */

const SRC = path.resolve(import.meta.dir, "..");
const ENTRY = path.join(SRC, "content", "index.ts");
const FORBIDDEN_FILES = [
  path.join(SRC, "schema", "index.ts"),
  path.join(SRC, "schema", "z.ts"),
  path.join(SRC, "schema", "configuration.ts"),
  path.join(SRC, "schema", "configuration-file.ts"),
  path.join(SRC, "schema", "parse.ts"),
  path.join(SRC, "services", "storage.ts"),
];
const FORBIDDEN_PACKAGES = ["zod", "psl"];

/** Runtime import specifiers of one file (skips `import type` and `export type`). */
function runtimeImports(source: string): string[] {
  const specs: string[] = [];
  const statement = /(?:^|\n)\s*(import|export)\s+(type\s+)?([^;]*?)\s*from\s*["']([^"']+)["']/g;
  for (const m of source.matchAll(statement)) {
    if (m[2]) continue; // import type / export type
    // `import { type A, type B } from` is type-only too.
    const names = m[3].replace(/^\{|\}$/g, "").split(",").map((n) => n.trim()).filter(Boolean);
    if (m[3].trim().startsWith("{") && names.length > 0 && names.every((n) => n.startsWith("type "))) continue;
    specs.push(m[4]);
  }
  for (const m of source.matchAll(/(?:^|\n)\s*import\s+["']([^"']+)["']/g)) specs.push(m[1]); // side-effect imports
  for (const m of source.matchAll(/\bimport\(\s*["']([^"']+)["']\s*\)/g)) specs.push(m[1]); // dynamic imports
  return specs;
}

function resolveLocal(from: string, spec: string): string | null {
  const base = path.resolve(path.dirname(from), spec.split("?")[0]);
  for (const candidate of [base, `${base}.ts`, `${base}.tsx`, path.join(base, "index.ts")]) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
  }
  return null;
}

/** Walks the runtime import graph from the entry. Returns file -> importer, and packages -> importer. */
function walk(entry: string) {
  const files = new Map<string, string | null>([[entry, null]]);
  const packages = new Map<string, string>();
  const queue = [entry];
  while (queue.length) {
    const file = queue.shift()!;
    if (!/\.(ts|tsx)$/.test(file)) continue;
    for (const spec of runtimeImports(readFileSync(file, "utf8"))) {
      if (spec.startsWith(".")) {
        const target = resolveLocal(file, spec);
        if (target && !files.has(target)) {
          files.set(target, file);
          queue.push(target);
        }
      } else {
        const name = spec.startsWith("@") ? spec.split("/").slice(0, 2).join("/") : spec.split("/")[0];
        if (!packages.has(name)) packages.set(name, file);
      }
    }
  }
  return { files, packages };
}

function chain(files: Map<string, string | null>, target: string): string {
  const parts: string[] = [];
  for (let f: string | null | undefined = target; f; f = files.get(f)) parts.unshift(path.relative(SRC, f));
  return parts.join(" -> ");
}

describe("content script import graph", () => {
  const { files, packages } = walk(ENTRY);

  it("walks the real graph (sanity check)", () => {
    expect(files.has(path.join(SRC, "services", "validated-copy.ts"))).toBe(true);
    expect(files.has(path.join(SRC, "engine", "extractions", "domain-extractor.ts"))).toBe(true);
    expect(packages.has("tldts")).toBe(true);
    expect(packages.has("re2js")).toBe(true);
  });

  for (const target of FORBIDDEN_FILES) {
    it(`does not import ${path.relative(SRC, target)} at runtime`, () => {
      expect(files.has(target) ? chain(files, target) : null).toBeNull();
    });
  }

  for (const pkg of FORBIDDEN_PACKAGES) {
    it(`does not import the ${pkg} package`, () => {
      expect(packages.has(pkg) ? `${pkg} <- ${path.relative(SRC, packages.get(pkg)!)}` : null).toBeNull();
    });
  }

  it("treats `import type` as erased and a value import as runtime", () => {
    expect(runtimeImports('import type { A } from "./a";\nimport { type B } from "./b";')).toEqual([]);
    expect(runtimeImports('import { c, type D } from "./c";\nexport { e } from "./e";\nimport "./side";')).toEqual([
      "./c",
      "./e",
      "./side",
    ]);
  });
});
