/**
 * Post-build step: write the per-browser builds.
 *
 * Vite writes the shared bundles to build/chrome/. This script writes the Chrome manifest
 * there, then copies the bundles to build/<browser>/ for every other browser and writes
 * that browser's manifest. Edge loads build/chrome/.
 */
import fs from 'node:fs';
import path from 'node:path';
import { BROWSER_TARGETS, mergeManifest, type ManifestJson } from '../src/build/manifest';

const root = path.resolve(import.meta.dir, '..');
const readJson = (file: string): ManifestJson => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));

const base = readJson('manifest/base.json');
const bundles = path.join(root, 'build', 'chrome');
if (!fs.existsSync(path.join(bundles, 'index.html'))) {
  throw new Error(`No bundles in ${bundles}. Run the Vite builds first.`);
}

for (const browser of BROWSER_TARGETS) {
  const outDir = path.join(root, 'build', browser);
  if (outDir !== bundles) {
    fs.rmSync(outDir, { recursive: true, force: true });
    fs.cpSync(bundles, outDir, { recursive: true });
  }
  const manifest = mergeManifest(base, readJson(`manifest/${browser}.json`));
  fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  console.log(`build/${browser}/manifest.json written`);
}
