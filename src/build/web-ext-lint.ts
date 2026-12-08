/**
 * Checks the `web-ext lint --output json` report of build/firefox/ against the warnings we
 * accept. `--warnings-as-errors` cannot work for us: two warnings come from React DOM and
 * will not go away. So the check fails on any error, on any warning that is not in
 * ACCEPTED_WARNINGS, and on an accepted entry that no longer matches its warnings (stale entry).
 * scripts/lint-firefox.ts runs it; CI calls `bun run lint:firefox`.
 */

export type LintMessage = {
  code: string;
  message: string;
  file?: string;
  line?: number | null;
  column?: number | null;
};

export type LintReport = {
  errors: LintMessage[];
  warnings: LintMessage[];
  notices: LintMessage[];
};

export type AcceptedWarning = {
  code: string;
  /** Matches the file path inside build/firefox/. */
  file: RegExp;
  /** How many warnings this entry must match, exactly. */
  count: number;
  /** Why the warning is safe. AMO reviewer notes can use the same text. */
  reason: string;
  /** Text that must occur in the 200 characters of the bundle before the flagged column. */
  sourceBefore?: string;
};

export const ACCEPTED_WARNINGS: AcceptedWarning[] = [
  {
    code: 'UNSAFE_VAR_ASSIGNMENT',
    file: /^assets\/main-[\w-]+\.js$/,
    count: 2,
    sourceBefore: '"__html"in',
    reason:
      "React DOM's own code for the dangerouslySetInnerHTML prop. Labeler never uses that prop " +
      '(an ESLint rule blocks it, and innerHTML/outerHTML/insertAdjacentHTML, in src/).',
  },
  {
    code: 'UNSUPPORTED_API',
    file: /^background\.js$/,
    count: 1,
    sourceBefore: 'chrome.sidePanel',
    reason:
      'chrome.sidePanel.setPanelBehavior is Chrome and Edge only. The call is feature-detected ' +
      '(src/background/index.ts) and never runs on Firefox, which uses sidebar_action.',
  },
];

export type LintCheck = { ok: boolean; problems: string[]; accepted: string[] };

const where = (m: LintMessage) => `${m.file ?? '?'}:${m.line ?? '?'}:${m.column ?? '?'}`;

/**
 * `readLine(file, line)` returns one line of a file in the build, so an entry with
 * `sourceBefore` can check that the warning points at the code it describes.
 */
export function checkLintReport(
  report: LintReport,
  readLine: (file: string, line: number) => string | undefined,
  accepted: AcceptedWarning[] = ACCEPTED_WARNINGS
): LintCheck {
  const problems: string[] = [];
  const acceptedLines: string[] = [];
  const matched = new Map<AcceptedWarning, number>();

  for (const e of report.errors) problems.push(`error ${e.code} at ${where(e)}: ${e.message}`);

  for (const w of report.warnings) {
    const entry = accepted.find((a) => {
      if (a.code !== w.code || !w.file || !a.file.test(w.file)) return false;
      if (!a.sourceBefore) return true;
      if (w.line == null || w.column == null) return false;
      const text = readLine(w.file, w.line);
      if (text === undefined) return false;
      return text.slice(Math.max(0, w.column - 200), w.column).includes(a.sourceBefore);
    });
    if (entry) {
      matched.set(entry, (matched.get(entry) ?? 0) + 1);
      acceptedLines.push(`accepted ${w.code} at ${where(w)}`);
    } else {
      problems.push(`warning ${w.code} at ${where(w)} is not accepted: ${w.message}`);
    }
  }

  for (const a of accepted) {
    const n = matched.get(a) ?? 0;
    if (n !== a.count) {
      problems.push(
        `accepted warning ${a.code} (${a.file}) matched ${n} time(s), expected ${a.count}. ` +
          'Update ACCEPTED_WARNINGS in src/build/web-ext-lint.ts.'
      );
    }
  }

  return { ok: problems.length === 0, problems, accepted: acceptedLines };
}
