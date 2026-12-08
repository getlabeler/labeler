/**
 * `bun run lint:firefox`: runs `web-ext lint` on build/firefox/ and checks the report
 * against the accepted warnings in src/build/web-ext-lint.ts. Run `bun run build` first.
 */
import fs from 'node:fs';
import path from 'node:path';
import { checkLintReport, type LintReport } from '../src/build/web-ext-lint';

const root = path.resolve(import.meta.dir, '..');
const sourceDir = path.join(root, 'build', 'firefox');
if (!fs.existsSync(path.join(sourceDir, 'manifest.json'))) {
  console.error('No build/firefox/manifest.json. Run `bun run build` first.');
  process.exit(1);
}

const webExt = path.join(root, 'node_modules', '.bin', 'web-ext');
const run = Bun.spawnSync([webExt, 'lint', '--source-dir', sourceDir, '--output', 'json', '--no-config-discovery'], {
  cwd: root,
  stdout: 'pipe',
  stderr: 'inherit',
});
const stdout = run.stdout.toString();

let report: LintReport;
try {
  report = JSON.parse(stdout.slice(stdout.indexOf('{'))) as LintReport;
} catch {
  console.error(`web-ext lint did not print a JSON report (exit ${run.exitCode}):\n${stdout}`);
  process.exit(1);
}

const lines = new Map<string, string[]>();
const readLine = (file: string, line: number): string | undefined => {
  const full = path.join(sourceDir, file);
  if (!full.startsWith(sourceDir + path.sep) || !fs.existsSync(full)) return undefined;
  if (!lines.has(file)) lines.set(file, fs.readFileSync(full, 'utf8').split('\n'));
  return lines.get(file)![line - 1];
};

const result = checkLintReport(report, readLine);
for (const line of result.accepted) console.log(line);
console.log(`web-ext lint: ${report.errors.length} errors, ${report.warnings.length} warnings, ${report.notices.length} notices`);
if (!result.ok) {
  for (const p of result.problems) console.error(p);
  process.exit(1);
}
console.log('web-ext lint: OK (only accepted warnings)');
