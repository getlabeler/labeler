/**
 * Checks that a release build can be reproduced from the source zip (BUILD.md).
 * `bun run package` runs this file before it builds, so a wrong Bun version or NODE_ENV
 * fails at once instead of after a full build. scripts/package.ts runs the checks again,
 * for when it is started directly.
 */
import fs from 'node:fs';
import path from 'node:path';
import { assertBunVersion, assertProductionEnv, buildDocProblems, pinnedBunVersion } from '../src/build/package';

export const root = path.resolve(import.meta.dir, '..');

/** Written by scripts/build-targets.ts, read by scripts/package.ts. Not part of any zip. */
export const BUILD_INFO_FILE = path.join(root, 'build', 'build-info.json');

export interface BuildInfo {
  bunVersion: string;
}

export function readPackageJson(): { version: string; packageManager?: unknown } {
  return JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
}

/** Throws on the first problem. Returns the pinned Bun version and the extension version. */
export function checkReleaseEnvironment(): { bunVersion: string; version: string } {
  const { version, packageManager } = readPackageJson();
  const bunVersion = pinnedBunVersion(packageManager);
  // Another Bun version can bundle different bytes, and AMO compares bytes.
  assertBunVersion(bunVersion, Bun.version);
  assertProductionEnv(process.env.NODE_ENV);
  const problems = buildDocProblems(fs.readFileSync(path.join(root, 'BUILD.md'), 'utf8'), bunVersion, version);
  if (problems.length > 0) throw new Error(`BUILD.md is out of date:\n  ${problems.join('\n  ')}`);
  return { bunVersion, version };
}

if (import.meta.main) {
  checkReleaseEnvironment();
}
