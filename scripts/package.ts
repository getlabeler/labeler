/**
 * Writes one upload-ready zip per browser build: build/labeler-<browser>-<version>.zip.
 * Run through `bun run package`, which builds first. The Chrome zip is also the Edge upload.
 *
 * On a clean git checkout it also writes build/labeler-source-<version>.zip (`git archive HEAD`),
 * the source upload AMO needs to rebuild the Firefox zip (BUILD.md). It skips that zip, with a
 * warning, when the tree has uncommitted changes or is not a git checkout.
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { BROWSER_TARGETS } from '../src/build/manifest';
import {
  assertBunVersion,
  assertRequiredFiles,
  createZip,
  isPackagedFile,
  pinnedBunVersion,
  sourceZipName,
  sourceZipSkipReason,
  toPosixPath,
  zipName,
  type PackageFile,
} from '../src/build/package';

const root = path.resolve(import.meta.dir, '..');
const buildDir = path.join(root, 'build');
const { version, packageManager } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')) as {
  version: string;
  packageManager?: unknown;
};

// Another Bun version can bundle different bytes, and AMO compares bytes.
assertBunVersion(pinnedBunVersion(packageManager), Bun.version);

/** Runs git in the project root. Returns null if git is missing or fails. */
function git(args: string[]): string | null {
  try {
    const result = Bun.spawnSync(['git', ...args], { cwd: root, stdout: 'pipe', stderr: 'pipe' });
    return result.exitCode === 0 ? result.stdout.toString() : null;
  } catch {
    return null; // git is not installed
  }
}

/** `git status --porcelain`, or null unless the project root is itself the top of a git checkout. */
function gitStatus(): string | null {
  const top = git(['rev-parse', '--show-toplevel'])?.trim();
  if (!top || path.resolve(top) !== root) return null;
  return git(['status', '--porcelain']);
}

function readBuild(dir: string): PackageFile[] {
  return fs
    .readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => toPosixPath(path.relative(dir, path.join(entry.parentPath, entry.name))))
    .filter(isPackagedFile)
    .map((relative) => ({ path: relative, data: new Uint8Array(fs.readFileSync(path.join(dir, relative))) }));
}

// Check every build before writing any zip, so a bad build cannot leave a mixed set behind.
const packages = BROWSER_TARGETS.map((browser) => {
  const dir = path.join(buildDir, browser);
  const label = `build/${browser}/`;
  if (!fs.existsSync(path.join(dir, 'manifest.json'))) {
    throw new Error(`${label}manifest.json not found. Run \`bun run build\` first.`);
  }
  const files = readBuild(dir);
  assertRequiredFiles(
    files.map((file) => file.path),
    label
  );
  const manifestVersion = (JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8')) as { version?: unknown }).version;
  if (manifestVersion !== version) {
    throw new Error(`${label}manifest.json has version ${JSON.stringify(manifestVersion)}, package.json has ${version}. Rebuild.`);
  }
  return { browser, files };
});

for (const { browser, files } of packages) {
  const zip = createZip(files);
  const out = path.join(buildDir, zipName(browser, version));
  // Write to a temporary name first, so a failed write never leaves a partial zip under the real name.
  const tmp = `${out}.tmp`;
  fs.writeFileSync(tmp, zip);
  fs.renameSync(tmp, out);
  const sha256 = createHash('sha256').update(zip).digest('hex');
  const note = browser === 'chrome' ? ' (Chrome Web Store and Edge Add-ons)' : '';
  console.log(`build/${path.basename(out)}${note}: ${files.length} files, ${zip.byteLength} bytes, sha256 ${sha256}`);
}

const skipReason = sourceZipSkipReason(gitStatus());
if (skipReason) {
  console.warn(`\nWARNING: build/${sourceZipName(version)} not written: ${skipReason}`);
} else {
  const out = path.join(buildDir, sourceZipName(version));
  const tmp = `${out}.tmp`;
  // .gitattributes `export-ignore` keeps tests, specs and other files the build does not need out of it.
  if (git(['archive', '--format=zip', `--output=${tmp}`, 'HEAD']) === null) {
    fs.rmSync(tmp, { force: true });
    throw new Error('git archive failed');
  }
  fs.renameSync(tmp, out);
  const zip = fs.readFileSync(out);
  const sha256 = createHash('sha256').update(zip).digest('hex');
  const commit = git(['rev-parse', '--short', 'HEAD'])?.trim();
  console.log(`build/${path.basename(out)} (AMO source upload, commit ${commit}): ${zip.byteLength} bytes, sha256 ${sha256}`);
}
