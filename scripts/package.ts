/**
 * Writes one upload-ready zip per browser build: build/labeler-<browser>-<version>.zip.
 * Run through `bun run package`, which builds first. The Chrome zip is also the Edge upload.
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { BROWSER_TARGETS } from '../src/build/manifest';
import { assertRequiredFiles, createZip, isPackagedFile, toPosixPath, zipName, type PackageFile } from '../src/build/package';

const root = path.resolve(import.meta.dir, '..');
const buildDir = path.join(root, 'build');
const { version } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')) as { version: string };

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
