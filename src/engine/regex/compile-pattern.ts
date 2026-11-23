import { RE2JS } from "re2js";

/**
 * Shared compile-and-validate function for every user-written pattern
 * (specs/spec.md requirement 6). It runs patterns on RE2JS, a pure-JavaScript
 * port of RE2 with linear-time matching, so no pattern can block the host page.
 */

/** Result of one successful match. Missing groups are undefined, never "". */
export interface PatternMatch {
  /** The whole matched text. */
  match: string;
  /** Start offset of the match in the input. */
  index: number;
  /** Numbered groups: groups[0] is group 1. Undefined when the group did not take part. */
  groups: (string | undefined)[];
  /** Named groups by name. Undefined when the group did not take part. */
  named: Record<string, string | undefined>;
}

export interface CompiledPattern {
  readonly source: string;
  readonly flags: string;
  /** True when the `g` flag is set (replace-all). Match functions always look for one match. */
  readonly global: boolean;
  /** True when the pattern matches anywhere in the input. Never throws. */
  test(input: string): boolean;
  /** First match, or undefined. Never throws. */
  exec(input: string): PatternMatch | undefined;
}

export type CompileResult =
  | { ok: true; matcher: CompiledPattern }
  | { ok: false; reason: string };

const FLAG_BITS: Record<string, number> = {
  i: RE2JS.CASE_INSENSITIVE,
  m: RE2JS.MULTILINE,
  s: RE2JS.DOTALL,
};

/** Flags that need no engine bit: `u` (RE2 is always Unicode aware) and `g` (read by callers). */
const ACCEPTED_FLAGS = new Set(["g", "i", "m", "s", "u"]);

/** Maps an engine error message to a short, clear reason for the user. */
function describeSyntaxError(message: string): string {
  if (/`\(\?[=!]/.test(message)) {
    return "Lookahead ((?= and (?!) is not supported.";
  }
  if (/`\(\?<[=!]/.test(message)) {
    return "Lookbehind ((?<= and (?<!) is not supported.";
  }
  if (/invalid escape sequence: `\\(\d|k)/.test(message)) {
    return "Backreferences (\\1 and \\k<name>) inside a pattern are not supported.";
  }
  return message.replace(/^error parsing regexp:\s*/i, "").replace(/^./, (c) => c.toUpperCase());
}

/**
 * Compiles a pattern with JS-style flags. Never throws. Returns a matcher, or a
 * rejection reason for invalid syntax, lookahead, lookbehind, backreferences,
 * unknown flags and repeated flags.
 */
export function compilePattern(pattern: string, flags = ""): CompileResult {
  const key = `${flags}/${pattern}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const result = compileUncached(pattern, flags);
  if (cache.size >= CACHE_LIMIT) cache.clear();
  cache.set(key, result);
  return result;
}

const CACHE_LIMIT = 200;
const cache = new Map<string, CompileResult>();

function compileUncached(pattern: string, flags: string): CompileResult {
  try {
    const seen = new Set<string>();
    let bits = 0;
    for (const f of flags) {
      if (!ACCEPTED_FLAGS.has(f)) {
        return { ok: false, reason: `Flag "${f}" is not supported. Use only g, i, m, s and u.` };
      }
      if (seen.has(f)) return { ok: false, reason: `Flag "${f}" is repeated.` };
      seen.add(f);
      bits |= FLAG_BITS[f] ?? 0;
    }

    let re: RE2JS;
    try {
      re = RE2JS.compile(pattern, bits);
    } catch (err) {
      return { ok: false, reason: describeSyntaxError(err instanceof Error ? err.message : String(err)) };
    }

    const names = Object.entries(re.namedGroups());
    const count = re.groupCount();

    const exec = (input: string): PatternMatch | undefined => {
      try {
        const m = re.matcher(input);
        if (!m.find()) return undefined;
        const groups: (string | undefined)[] = [];
        for (let i = 1; i <= count; i++) groups.push(m.group(i) ?? undefined);
        const named: Record<string, string | undefined> = {};
        for (const [name, idx] of names) named[name] = groups[idx - 1];
        return { match: m.group(0) as string, index: m.start(), groups, named };
      } catch {
        return undefined;
      }
    };

    return {
      ok: true,
      matcher: {
        source: pattern,
        flags,
        global: seen.has("g"),
        test(input: string) {
          try {
            return re.matcher(input).find();
          } catch {
            return false;
          }
        },
        exec,
      },
    };
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : "Invalid pattern." };
  }
}

/** Splits `/pattern/flags` syntax. Returns undefined when the text is a plain pattern. */
export function parseSlashPattern(text: string): { pattern: string; flags: string } | undefined {
  const m = text.match(/^\/(.+)\/([gimsuy]*)$/);
  return m ? { pattern: m[1], flags: m[2] } : undefined;
}
