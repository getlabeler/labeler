/**
 * Post-build step: write the per-browser builds.
 *
 * Vite writes the shared bundles to build/chrome/. This script writes the Chrome manifest
 * there, then copies the bundles to build/<browser>/ for every other browser and writes
 * that browser's manifest. Edge loads build/chrome/. It also copies the license and
 * attribution files into every build.
 */
import fs from 'node:fs';
import path from 'node:path';
import { BROWSER_TARGETS, buildManifest, type ManifestJson } from '../src/build/manifest';
import { BUILD_INFO_FILE, type BuildInfo } from './release-checks';

const root = path.resolve(import.meta.dir, '..');
const readJson = (file: string): ManifestJson => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));

const base = readJson('manifest/base.json');
// package.json is the single source of the extension version.
const { version } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')) as { version: unknown };
const bundles = path.join(root, 'build', 'chrome');
if (!fs.existsSync(path.join(bundles, 'index.html'))) {
  throw new Error(`No bundles in ${bundles}. Run the Vite builds first.`);
}

// Build and check every manifest before writing anything, so an error cannot leave a
// half-written build (for example Chrome's manifest copied into build/firefox/).
const manifests = BROWSER_TARGETS.map(
  (browser) => [browser, buildManifest(base, readJson(`manifest/${browser}.json`), version)] as const
);

// Ship the license and attribution files in every package. Store users cannot see the repo,
// so the credits for Twemoji (CC-BY 4.0) and the Public Suffix List (MPL-2.0) must travel with the build.
for (const file of ['LICENSE', 'NOTICE', 'THIRD_PARTY_NOTICES.md']) {
  fs.copyFileSync(path.join(root, file), path.join(bundles, file));
}

for (const [browser, manifest] of manifests) {
  const outDir = path.join(root, 'build', browser);
  if (outDir !== bundles) {
    fs.rmSync(outDir, { recursive: true, force: true });
    fs.cpSync(bundles, outDir, { recursive: true });
  }
  fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  console.log(`build/${browser}/manifest.json written`);
}

// scripts/package.ts refuses to zip a build made by a Bun version other than the pinned one.
const buildInfo: BuildInfo = { bunVersion: Bun.version };
fs.writeFileSync(BUILD_INFO_FILE, JSON.stringify(buildInfo, null, 2) + '\n');
