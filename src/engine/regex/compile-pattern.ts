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
  /**
   * Replaces the first match, or every match when `all` is true. The replacement
   * expands `$1`..`$99`, `$<name>`, `$&`, `` $` ``, `$'` and `$$` as in JavaScript; a group
   * that did not take part inserts "". Returns undefined if the engine fails. Never throws.
   */
  replace(input: string, replacement: string, all: boolean): string | undefined;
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
    return "Lookahead (?= and (?! is not supported.";
  }
  if (/`\(\?<[=!]/.test(message)) {
    return "Lookbehind (?<= and (?<! is not supported.";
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
        const named: Record<string, string | undefined> = Object.create(null);
        for (const [name, idx] of names) named[name] = groups[idx - 1];
        return { match: m.group(0) as string, index: m.start(), groups, named };
      } catch {
        return undefined;
      }
    };

    const replace = (input: string, replacement: string, all: boolean): string | undefined => {
      try {
        const m = re.matcher(input);
        let out = "";
        let last = 0;
        let from = 0;
        while (from <= input.length && m.find(from)) {
          const start = m.start();
          const end = m.end();
          const groups: (string | undefined)[] = [];
          for (let i = 1; i <= count; i++) groups.push(m.group(i) ?? undefined);
          const named: Record<string, string | undefined> = Object.create(null);
          for (const [name, idx] of names) named[name] = groups[idx - 1];
          out += input.slice(last, start);
          out += expandReplacement(replacement, input, start, end, groups, named, names.length > 0);
          last = end;
          if (!all) break;
          // An empty match must still advance, by one whole code point.
          from = end > start ? end : end + (input.codePointAt(end)! > 0xffff ? 2 : 1);
        }
        return out + input.slice(last);
      } catch {
        return undefined;
      }
    };

    return {
      ok: true,
      matcher: {
        replace,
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

/** Expands a JavaScript-style replacement string for one match. */
function expandReplacement(
  replacement: string,
  input: string,
  start: number,
  end: number,
  groups: readonly (string | undefined)[],
  named: Readonly<Record<string, string | undefined>>,
  hasNamedGroups: boolean
): string {
  let out = "";
  for (let i = 0; i < replacement.length; i++) {
    const ch = replacement[i];
    if (ch !== "$" || i + 1 >= replacement.length) {
      out += ch;
      continue;
    }
    const next = replacement[i + 1];
    if (next === "$") {
      out += "$";
      i++;
    } else if (next === "&") {
      out += input.slice(start, end);
      i++;
    } else if (next === "`") {
      out += input.slice(0, start);
      i++;
    } else if (next === "'") {
      out += input.slice(end);
      i++;
    } else if (next === "<" && hasNamedGroups) {
      const close = replacement.indexOf(">", i + 2);
      if (close === -1) {
        out += ch;
        continue;
      }
      const name = replacement.slice(i + 2, close);
      out += Object.prototype.hasOwnProperty.call(named, name) ? (named[name] ?? "") : "";
      i = close;
    } else if (next >= "0" && next <= "9") {
      // Two digits when that group exists, else one digit; $0 and unknown groups stay literal.
      const two = replacement.slice(i + 1, i + 3);
      const twoNum = /^\d\d$/.test(two) ? Number(two) : NaN;
      if (twoNum >= 1 && twoNum <= groups.length) {
        out += groups[twoNum - 1] ?? "";
        i += 2;
      } else if (Number(next) >= 1 && Number(next) <= groups.length) {
        out += groups[Number(next) - 1] ?? "";
        i += 1;
      } else {
        out += ch;
      }
    } else {
      out += ch;
    }
  }
  return out;
}

/** Splits `/pattern/flags` syntax. Returns undefined when the text is a plain pattern. */
export function parseSlashPattern(text: string): { pattern: string; flags: string } | undefined {
  const m = text.match(/^\/(.+)\/([gimsuy]*)$/);
  return m ? { pattern: m[1], flags: m[2] } : undefined;
}
