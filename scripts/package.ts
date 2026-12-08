/**
 * Writes one upload-ready zip per browser build: build/labeler-<browser>-<version>.zip.
 * Run through `bun run package`, which builds first. The Chrome zip is also the Edge upload.
 *
 * On a clean git checkout it also writes build/labeler-source-<version>.zip (`git archive HEAD`),
 * the source upload AMO needs to rebuild the Firefox zip (BUILD.md). It skips that zip, with a
 * warning, when the tree has uncommitted changes, when the build inputs hold git-ignored files,
 * or when this is not a git checkout.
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
  sourceZipName,
  sourceZipSkipReason,
  toPosixPath,
  zipName,
  type PackageFile,
} from '../src/build/package';
import { BUILD_INFO_FILE, checkReleaseEnvironment, root, type BuildInfo } from './release-checks';

const buildDir = path.join(root, 'build');
const { bunVersion, version } = checkReleaseEnvironment();

// The check above covers this process. The bundles may come from an earlier `bun run build`.
if (!fs.existsSync(BUILD_INFO_FILE)) throw new Error('build/build-info.json not found. Run `bun run build` first.');
const builtWith = (JSON.parse(fs.readFileSync(BUILD_INFO_FILE, 'utf8')) as BuildInfo).bunVersion;
try {
  assertBunVersion(bunVersion, builtWith);
} catch {
  throw new Error(`build/ was made with Bun ${builtWith}, but packaging needs Bun ${bunVersion}. Rebuild with \`bun run package\`.`);
}

/** Paths the build reads. Git-ignored files in them reach the store zips but not the source zip. */
const BUILD_INPUTS = ['src', 'public', 'manifest', 'scripts', 'index.html', 'package.json', 'bunfig.toml', 'LICENSE', 'NOTICE', 'THIRD_PARTY_NOTICES.md'];

/** Runs git in the project root. Returns null if git is not installed. */
function git(args: string[]): { ok: boolean; stdout: string; stderr: string } | null {
  try {
    const result = Bun.spawnSync(['git', ...args], { cwd: root, stdout: 'pipe', stderr: 'pipe' });
    return { ok: result.exitCode === 0, stdout: result.stdout.toString(), stderr: result.stderr.toString().trim() };
  } catch {
    return null;
  }
}

/** Runs git and returns its output. Throws with git's own message if it fails. */
function gitOrThrow(args: string[]): string {
  const result = git(args);
  if (!result) throw new Error(`git is not installed (git ${args.join(' ')})`);
  if (!result.ok) throw new Error(`git ${args.join(' ')} failed: ${result.stderr}`);
  return result.stdout;
}

/**
 * The changed and untracked files, plus the git-ignored files in the build inputs (`!! ` lines).
 * Null when git is not installed or the project root is not the top of a git checkout.
 */
function gitStatus(): string | null {
  const topLevel = git(['rev-parse', '--show-toplevel']);
  if (!topLevel) return null;
  if (!topLevel.ok) {
    if (/not a git repository/i.test(topLevel.stderr)) return null;
    // For example "detected dubious ownership": a checkout that git refuses to read.
    throw new Error(`git rev-parse --show-toplevel failed: ${topLevel.stderr}`);
  }
  if (path.resolve(topLevel.stdout.trim()) !== root) return null;
  // --untracked-files=all overrides a status.showUntrackedFiles=no setting.
  const changed = gitOrThrow(['status', '--porcelain', '--untracked-files=all']);
  const ignored = gitOrThrow(['status', '--porcelain', '--untracked-files=all', '--ignored=matching', '--', ...BUILD_INPUTS])
    .split('\n')
    .filter((line) => line.startsWith('!! '))
    .join('\n');
  return `${changed}\n${ignored}`;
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

const sourceZip = path.join(buildDir, sourceZipName(version));
// The store zips were just rewritten. Never leave an older source zip next to them,
// whether the new one is skipped or git fails.
fs.rmSync(sourceZip, { force: true });
const skipReason = sourceZipSkipReason(gitStatus());
if (skipReason) {
  console.warn(`\nWARNING: build/${path.basename(sourceZip)} not written: ${skipReason}`);
} else {
  const tmp = `${sourceZip}.tmp`;
  // .gitattributes `export-ignore` keeps tests, specs and other files the build does not need out of it.
  try {
    gitOrThrow(['archive', '--format=zip', `--output=${tmp}`, 'HEAD']);
  } catch (error) {
    fs.rmSync(tmp, { force: true });
    throw error;
  }
  fs.renameSync(tmp, sourceZip);
  const zip = fs.readFileSync(sourceZip);
  const sha256 = createHash('sha256').update(zip).digest('hex');
  const commit = gitOrThrow(['rev-parse', '--short', 'HEAD']).trim();
  console.log(`build/${path.basename(sourceZip)} (AMO source upload, commit ${commit}): ${zip.byteLength} bytes, sha256 ${sha256}`);
}
