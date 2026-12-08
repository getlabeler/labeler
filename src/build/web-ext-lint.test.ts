import { describe, expect, test } from 'bun:test';
import { checkLintReport, type AcceptedWarning, type LintReport } from './web-ext-lint';

const accepted: AcceptedWarning[] = [
  { code: 'UNSAFE_VAR_ASSIGNMENT', file: /^assets\/main-\w+\.js$/, count: 1, sourceBefore: '"__html"in', reason: 'react' },
  { code: 'UNSUPPORTED_API', file: /^background\.js$/, count: 1, reason: 'detected' },
];

const files: Record<string, string> = {
  'assets/main-abc.js': 'x;if(typeof l!="object"||!("__html"in l))throw 1;t.innerHTML=s',
  'assets/other.js': 'el.innerHTML=userText',
};
const readLine = (file: string, line: number) => files[file]?.split('\n')[line - 1];
const reactColumn = files['assets/main-abc.js'].indexOf('t.innerHTML');

const report = (warnings: LintReport['warnings'], errors: LintReport['errors'] = []): LintReport => ({
  errors,
  warnings,
  notices: [],
});
const react = { code: 'UNSAFE_VAR_ASSIGNMENT', message: 'innerHTML', file: 'assets/main-abc.js', line: 1, column: reactColumn };
const sidePanel = { code: 'UNSUPPORTED_API', message: 'sidePanel', file: 'background.js', line: 1, column: 1 };

describe('checkLintReport', () => {
  test('passes when every warning is accepted and every entry matches its count', () => {
    const result = checkLintReport(report([react, sidePanel]), readLine, accepted);
    expect(result.problems).toEqual([]);
    expect(result.ok).toBe(true);
    expect(result.accepted).toHaveLength(2);
  });

  test('fails on any error', () => {
    const result = checkLintReport(report([react, sidePanel], [{ code: 'MANIFEST_FIELD_INVALID', message: 'bad' }]), readLine, accepted);
    expect(result.ok).toBe(false);
    expect(result.problems[0]).toContain('MANIFEST_FIELD_INVALID');
  });

  test('fails on a warning that no entry accepts', () => {
    const extra = { code: 'UNSAFE_VAR_ASSIGNMENT', message: 'innerHTML', file: 'assets/other.js', line: 1, column: 10 };
    const result = checkLintReport(report([react, sidePanel, extra]), readLine, accepted);
    expect(result.ok).toBe(false);
    expect(result.problems).toEqual([expect.stringContaining('assets/other.js:1:10 is not accepted')]);
  });

  test('fails when the flagged code is not the code the entry describes', () => {
    const moved = { ...react, column: 5 }; // "__html" is not before column 5
    const result = checkLintReport(report([moved, sidePanel]), readLine, accepted);
    expect(result.ok).toBe(false);
    expect(result.problems.some((p) => p.includes('is not accepted'))).toBe(true);
  });

  test('fails on a stale entry (fewer matches than its count)', () => {
    const result = checkLintReport(report([react]), readLine, accepted);
    expect(result.ok).toBe(false);
    expect(result.problems).toEqual([expect.stringContaining('UNSUPPORTED_API (/^background\\.js$/) matched 0 time(s), expected 1')]);
  });

  test('fails when an entry matches more warnings than its count', () => {
    const result = checkLintReport(report([react, react, sidePanel]), readLine, accepted);
    expect(result.ok).toBe(false);
    expect(result.problems).toEqual([expect.stringContaining('matched 2 time(s), expected 1')]);
  });
});
