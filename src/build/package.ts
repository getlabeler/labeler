/**
 * Store packaging: turns a per-browser build folder into an upload-ready zip.
 *
 * The zips must be deterministic. AMO rebuilds the extension from the source package and
 * compares the result with the uploaded zip, so packaging the same files twice has to give
 * the same bytes: entries are sorted, and every entry gets the same timestamp, permissions
 * and compression level.
 */
import { zipSync, type Zippable } from 'fflate';
import type { BrowserTarget } from './manifest';

export interface PackageFile {
  /** Path relative to the build folder. Either separator is accepted; the zip uses `/`. */
  path: string;
  data: Uint8Array;
}

/** Files every store package must contain. */
export const REQUIRED_FILES = ['manifest.json', 'LICENSE', 'NOTICE', 'THIRD_PARTY_NOTICES.md'] as const;

/** OS junk that must never reach a store package. Compared case-insensitively. */
const JUNK_FILES = new Set(['thumbs.db', 'desktop.ini']);

/** The zip epoch. DOS timestamps are local time, so this gives the same bytes in every time zone. */
const FIXED_MTIME = new Date(1980, 0, 1, 0, 0, 0);
const UNIX_OS = 3;
/** Regular file, rw-r--r--, in the high 16 bits of the external attributes. */
const FILE_ATTRS = (0o100644 << 16) >>> 0;
const COMPRESSION_LEVEL = 9;

export const toPosixPath = (filePath: string): string => filePath.replace(/\\/g, '/');

/** Whether a file from the build folder belongs in the store package. */
export function isPackagedFile(relativePath: string): boolean {
  const segments = toPosixPath(relativePath).split('/');
  const name = segments[segments.length - 1];
  if (segments.some((segment) => segment.startsWith('.'))) return false;
  if (name.endsWith('.map')) return false;
  return !JUNK_FILES.has(name.toLowerCase());
}

export const zipName = (browser: BrowserTarget, version: string): string => `labeler-${browser}-${version}.zip`;

/** Sorts by code unit, not by locale, so the order is the same on every machine. */
const byPath = (a: PackageFile, b: PackageFile): number => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0);

/** Writes a deterministic zip: the same files in any order give the same bytes. */
export function createZip(files: PackageFile[]): Uint8Array {
  const entries = files.map((file) => ({ path: toPosixPath(file.path), data: file.data })).sort(byPath);
  const zippable: Zippable = {};
  for (const { path, data } of entries) {
    if (path in zippable) throw new Error(`Duplicate file in package: ${path}`);
    zippable[path] = data;
  }
  // fflate writes object keys in insertion order, except that integer-like keys ("1", "42")
  // always come first. Refuse them rather than ship an order that depends on that rule.
  const integerLike = entries.find(({ path }) => /^(0|[1-9]\d*)$/.test(path));
  if (integerLike) throw new Error(`Cannot package a root file named like an integer: ${integerLike.path}`);
  return zipSync(zippable, { level: COMPRESSION_LEVEL, mtime: FIXED_MTIME, os: UNIX_OS, attrs: FILE_ATTRS });
}

/** Throws if a required file is missing from the package's file list. */
export function assertRequiredFiles(paths: string[], label: string): void {
  const present = new Set(paths.map(toPosixPath));
  const missing = REQUIRED_FILES.filter((file) => !present.has(file));
  if (missing.length > 0) {
    throw new Error(`${label} is missing ${missing.join(', ')}. Run \`bun run build\` first.`);
  }
}

export const sourceZipName = (version: string): string => `labeler-source-${version}.zip`;

/**
 * Reads the pinned Bun version from package.json's `packageManager` field (`bun@x.y.z`).
 * BUILD.md, CI and the release build all use this version, so the store zips can be rebuilt byte for byte.
 */
export function pinnedBunVersion(packageManager: unknown): string {
  const match = typeof packageManager === 'string' ? /^bun@(\d+\.\d+\.\d+)$/.exec(packageManager) : null;
  if (!match) throw new Error(`package.json "packageManager" must be "bun@<x.y.z>", got ${JSON.stringify(packageManager)}.`);
  return match[1];
}

/** Throws unless the running Bun is the pinned one: another version can bundle different bytes. */
export function assertBunVersion(pinned: string, running: string): void {
  if (pinned !== running) {
    throw new Error(
      `Packaging needs Bun ${pinned} (package.json "packageManager"), but this is Bun ${running}. ` +
        `Install it with: curl -fsSL https://bun.sh/install | bash -s "bun-v${pinned}"`
    );
  }
}

/**
 * Throws unless NODE_ENV is unset or "production". Vite bundles React's development build
 * when NODE_ENV is "development", and Bun loads NODE_ENV from a `.env` file too.
 */
export function assertProductionEnv(nodeEnv: string | undefined): void {
  if (nodeEnv !== undefined && nodeEnv !== 'production') {
    throw new Error(
      `Packaging needs NODE_ENV unset or "production", but it is ${JSON.stringify(nodeEnv)} ` +
        '(from the shell or a .env file). Vite would bundle development code.'
    );
  }
}

/**
 * Lists the places where BUILD.md names a Bun or extension version that is not the one in package.json.
 * BUILD.md ships in the source zip, so a stale version sends the AMO reviewer the wrong instructions.
 */
export function buildDocProblems(text: string, bunVersion: string, version: string): string[] {
  const problems: string[] = [];
  const check = (pattern: RegExp, expected: string, what: string) => {
    let found = false;
    for (const match of text.matchAll(pattern)) {
      found = true;
      if (match[1] !== expected) problems.push(`BUILD.md has "${match[0]}", but the ${what} is ${expected}.`);
    }
    if (!found) problems.push(`BUILD.md does not name the ${what} (${expected}).`);
  };
  check(/\bBun (\d+\.\d+\.\d+)/g, bunVersion, 'pinned Bun version');
  check(/bun-v(\d+\.\d+\.\d+)/g, bunVersion, 'pinned Bun version');
  check(/labeler-(?:source|firefox|chrome)-(\d+(?:\.\d+){1,3})\.zip/g, version, 'package.json version');
  return problems;
}

/**
 * Why the source zip cannot be written, or null if it can. The source zip is `git archive HEAD`,
 * so it only matches the store zips when the build ran on a clean checkout of HEAD.
 *
 * @param gitStatus output of `git status --porcelain --untracked-files=all`, with the ignored
 *   files in the build inputs (`!! ` lines) appended, or null when this is not a git checkout
 *   (for example a reviewer's copy, unzipped from the source zip itself).
 */
export function sourceZipSkipReason(gitStatus: string | null): string | null {
  if (gitStatus === null) return 'not a git checkout (normal when building from the source zip)';
  const lines = gitStatus.split('\n').filter((line) => line.trim() !== '');
  if (lines.length === 0) return null;
  const list = (items: string[]) => {
    const shown = items.slice(0, 5).map((line) => `  ${line}`);
    if (items.length > 5) shown.push(`  … and ${items.length - 5} more`);
    return shown.join('\n');
  };
  const ignored = lines.filter((line) => line.startsWith('!! '));
  const changed = lines.filter((line) => !line.startsWith('!! '));
  const reasons: string[] = [];
  if (changed.length > 0) reasons.push(`the working tree has uncommitted changes, so the store zips may not match HEAD:\n${list(changed)}`);
  if (ignored.length > 0) {
    reasons.push(`the build inputs hold git-ignored files, which the build can read but git archive leaves out:\n${list(ignored)}`);
  }
  return reasons.join('\n');
}
