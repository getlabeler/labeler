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
