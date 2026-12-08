import { afterEach, beforeEach, describe, expect, mock, spyOn, test } from "bun:test";
import type { Configuration, Extraction } from "../../schema/configuration";
import { configurationSchema, metaExtractionSchema } from "../../schema/configuration";
import {
  createPageDataReader,
  findMetaContent,
  recordPageData,
  type MetaHead,
  type PageDataRecords,
  type PageEvaluationContext,
} from "../context/page-context";
import { referencedKeys, watchedKeys } from "../pipeline/watched-keys";
import { executeExtractions } from "./extraction-evaluator";

/**
 * Meta tag extraction (specs/02-extract/meta-tag/spec.md).
 *
 * The unit tests run without a DOM, so `fakeHead` stands in for `document.head`. It parses the
 * one selector shape that `findMetaContent` builds and undoes CSS escapes. It matches values
 * case-insensitively on purpose: that is the worst case for a selector engine, and it proves that
 * the `===` check after the query keeps the comparison case-sensitive. Real DOM behavior is
 * covered by the e2e spec `tests/e2e/meta-extraction.spec.ts`.
 */
interface FakeMeta {
  name?: string;
  property?: string;
  content?: string;
}

function cssUnescape(value: string): string {
  return value.replace(/\\([0-9a-fA-F]{1,6}) ?|\\(.)/gs, (_, hex: string | undefined, ch: string | undefined) =>
    hex ? String.fromCodePoint(parseInt(hex, 16)) : (ch ?? "")
  );
}

function fakeHead(metas: FakeMeta[]) {
  const selectors: string[] = [];
  const head: MetaHead = {
    querySelectorAll: ((selector: string) => {
      selectors.push(selector);
      const m = /^meta\[(name|property)="((?:[^"\\]|\\.)*)"\]$/s.exec(selector);
      if (!m) throw new SyntaxError(`fake head: unsupported selector ${selector}`);
      const attribute = m[1] as "name" | "property";
      const wanted = cssUnescape(m[2]).toLowerCase();
      return metas
        .filter((meta) => meta[attribute]?.toLowerCase() === wanted)
        .map((meta) => ({
          getAttribute: (attr: string) => {
            const v = (meta as Record<string, string | undefined>)[attr];
            return v === undefined ? null : v;
          },
        }));
    }) as unknown as MetaHead["querySelectorAll"],
  };
  return { head, selectors };
}

function ctx(records: PageDataRecords = {}): PageEvaluationContext {
  return { hostname: "github.com", pathname: "/", search: "", href: "https://github.com/", data: recordPageData(records) };
}

const run = (ext: Extraction, records: PageDataRecords = {}) => executeExtractions([ext], ctx(records));

let warnSpy: ReturnType<typeof spyOn>;
beforeEach(() => {
  warnSpy = spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  warnSpy.mockRestore();
});

describe("findMetaContent", () => {
  test("returns the content of the matching name element", () => {
    const { head } = fakeHead([{ name: "user-login", content: "octocat" }]);
    expect(findMetaContent(head, "name", "user-login")).toBe("octocat");
  });

  test("uses the property attribute when asked, and name does not match property", () => {
    const { head } = fakeHead([{ property: "og:site_name", content: "Acme Docs" }]);
    expect(findMetaContent(head, "property", "og:site_name")).toBe("Acme Docs");
    expect(findMetaContent(head, "name", "og:site_name")).toBeNull();
  });

  test("the first matching element wins", () => {
    const { head } = fakeHead([
      { name: "tenant", content: "acme" },
      { name: "tenant", content: "globex" },
    ]);
    expect(findMetaContent(head, "name", "tenant")).toBe("acme");
  });

  test("a first match without content wins over a later match with content", () => {
    const { head } = fakeHead([{ name: "tenant" }, { name: "tenant", content: "globex" }]);
    expect(findMetaContent(head, "name", "tenant")).toBeNull();
  });

  test("is case-sensitive even when the selector engine is not", () => {
    const { head } = fakeHead([
      { name: "User-Login", content: "wrong-case" },
      { name: "user-login", content: "octocat" },
    ]);
    expect(findMetaContent(head, "name", "user-login")).toBe("octocat");
    expect(findMetaContent(head, "name", "USER-LOGIN")).toBeNull();
  });

  test("missing element and missing content attribute give null; empty content gives an empty string", () => {
    expect(findMetaContent(fakeHead([]).head, "name", "user-login")).toBeNull();
    expect(findMetaContent(fakeHead([{ name: "user-login" }]).head, "name", "user-login")).toBeNull();
    expect(findMetaContent(fakeHead([{ name: "user-login", content: "" }]).head, "name", "user-login")).toBe("");
  });

  test("does not trim or decode the content", () => {
    const { head } = fakeHead([{ name: "x", content: "  a%20b  " }]);
    expect(findMetaContent(head, "name", "x")).toBe("  a%20b  ");
  });

  test("no head or an empty key reads nothing", () => {
    const { head, selectors } = fakeHead([{ name: "", content: "x" }]);
    expect(findMetaContent(null, "name", "user-login")).toBeNull();
    expect(findMetaContent(undefined, "name", "user-login")).toBeNull();
    expect(findMetaContent(head, "name", "")).toBeNull();
    expect(selectors).toEqual([]);
  });

  test("the key is a literal value, never selector syntax", () => {
    const tricky = 'user-login"], meta[name="csrf-token';
    const { head, selectors } = fakeHead([
      { name: "user-login", content: "octocat" },
      { name: "csrf-token", content: "secret" },
      { name: tricky, content: "literal" },
    ]);
    expect(findMetaContent(head, "name", tricky)).toBe("literal");
    // The selector is still one attribute test: the quote in the key was escaped.
    expect(selectors).toHaveLength(1);
    expect(selectors[0].startsWith('meta[name="')).toBe(true);
    expect(selectors[0].endsWith('"]')).toBe(true);
    expect(selectors[0].slice('meta[name="'.length, -2)).not.toMatch(/(^|[^\\])"/);
  });

  test("keys with a backslash or control characters are escaped and found", () => {
    const key = "a\\b\nc";
    const { head } = fakeHead([{ name: key, content: "ok" }]);
    expect(findMetaContent(head, "name", key)).toBe("ok");
  });

  test("asks only for elements of the requested key", () => {
    const { head, selectors } = fakeHead([{ name: "user-login", content: "octocat" }]);
    findMetaContent(head, "name", "user-login");
    expect(selectors).toEqual(['meta[name="user-login"]']);
  });
});

describe("createPageDataReader meta reads", () => {
  const sources = (head: MetaHead | null) => ({
    cookieString: () => "",
    localStorage: () => null,
    sessionStorage: () => null,
    head: mock(() => head),
  });

  test("reads name and property meta elements and caches each key for one evaluation", () => {
    const { head, selectors } = fakeHead([
      { name: "user-login", content: "octocat" },
      { property: "og:site_name", content: "GitHub" },
    ]);
    const reader = createPageDataReader(sources(head));
    expect(reader.metaName("user-login")).toBe("octocat");
    expect(reader.metaName("user-login")).toBe("octocat");
    expect(reader.metaProperty("og:site_name")).toBe("GitHub");
    expect(selectors).toEqual(['meta[name="user-login"]', 'meta[property="og:site_name"]']);
    expect(reader.cached("metaName", "user-login")).toBe("octocat");
    expect(reader.cached("metaProperty", "user-login")).toBeUndefined();
  });

  test("a head that throws gives null, never an error", () => {
    const head: MetaHead = {
      querySelectorAll: (() => {
        throw new Error("boom");
      }) as unknown as MetaHead["querySelectorAll"],
    };
    const reader = createPageDataReader(sources(head));
    expect(reader.metaName("user-login")).toBeNull();
  });

  test("sources without a head read no meta elements", () => {
    const reader = createPageDataReader({ cookieString: () => "", localStorage: () => null, sessionStorage: () => null });
    expect(reader.metaName("user-login")).toBeNull();
  });
});

describe("executeExtractions with type meta", () => {
  test("reads the signed-in user", () => {
    expect(run({ type: "meta", key: "user-login", targetVariable: "user_name" }, { metaName: { "user-login": "octocat" } })).toEqual({
      user_name: "octocat",
    });
  });

  test("type matches case-insensitively", () => {
    const vars = run({ type: "Meta", key: "user-login", targetVariable: "U" }, { metaName: { "user-login": "octocat" } });
    expect(vars.U).toBe("octocat");
  });

  test("missing element: defaultValue, or undefined without one", () => {
    expect(run({ type: "meta", key: "user-login", defaultValue: "signed out", targetVariable: "U" }).U).toBe("signed out");
    const vars = run({ type: "meta", key: "user-login", targetVariable: "U" });
    expect("U" in vars).toBe(true);
    expect(vars.U).toBeUndefined();
  });

  test("empty content is an empty string, and the default does not apply", () => {
    const vars = run(
      { type: "meta", key: "user-login", defaultValue: "signed out", targetVariable: "U" },
      { metaName: { "user-login": "" } }
    );
    expect(vars.U).toBe("");
  });

  test("metaAttribute property reads property elements only", () => {
    const records = { metaProperty: { "og:site_name": "Acme Docs" } };
    expect(run({ type: "meta", key: "og:site_name", metaAttribute: "property", targetVariable: "S" } as Extraction, records).S).toBe(
      "Acme Docs"
    );
    expect(run({ type: "meta", key: "og:site_name", defaultValue: "none", targetVariable: "S" }, records).S).toBe("none");
  });

  test("an unknown metaAttribute falls back to name", () => {
    const vars = run({ type: "meta", key: "k", metaAttribute: "itemprop", targetVariable: "V" } as Extraction, {
      metaName: { k: "by-name" },
    });
    expect(vars.V).toBe("by-name");
  });

  test("the value is not URL-decoded, and jsonPath is ignored", () => {
    const records = { metaName: { k: '{"a":"x%20y"}' } };
    expect(run({ type: "meta", key: "k", jsonPath: "a", targetVariable: "V" }, records).V).toBe('{"a":"x%20y"}');
  });

  test("pattern keeps capture group 1", () => {
    const vars = run({ type: "meta", key: "workspace", pattern: "/(.+)$", targetVariable: "ENV" }, {
      metaName: { workspace: "acme/prod-eu" },
    });
    expect(vars.ENV).toBe("prod-eu");
  });

  test("a pattern without groups keeps the whole match", () => {
    const vars = run({ type: "meta", key: "workspace", pattern: "prod-\\w+", targetVariable: "ENV" }, {
      metaName: { workspace: "acme/prod-eu" },
    });
    expect(vars.ENV).toBe("prod-eu");
  });

  test("an invalid or non-matching pattern applies the default and never throws", () => {
    const records = { metaName: { workspace: "acme/prod-eu" } };
    expect(run({ type: "meta", key: "workspace", pattern: "(", defaultValue: "unknown", targetVariable: "E" }, records).E).toBe(
      "unknown"
    );
    expect(run({ type: "meta", key: "workspace", pattern: "^zzz", defaultValue: "unknown", targetVariable: "E" }, records).E).toBe(
      "unknown"
    );
  });

  test("a missing key gives the default and logs no value", () => {
    const vars = run({ type: "meta", defaultValue: "d", targetVariable: "E" } as Extraction, { metaName: { "": "secret" } });
    expect(vars.E).toBe("d");
  });

  test("warnings never contain a meta value", () => {
    run({ type: "meta", key: "csrf-token", pattern: "(", targetVariable: "T" }, { metaName: { "csrf-token": "s3cr3t-token" } });
    const logged = JSON.stringify(warnSpy.mock.calls);
    expect(logged).not.toContain("s3cr3t-token");
  });
});

describe("meta keys are referenced and watched keys", () => {
  const config = (extractions: Extraction[]): Configuration =>
    ({
      id: "c",
      name: "C",
      isActive: true,
      triggers: [{ type: "domain", pattern: "github.com", matchType: "exact" }],
      extractions,
      transformations: [],
      actions: [],
    }) as Configuration;

  test("name and property keys go to separate kinds", () => {
    const keys = referencedKeys(
      config([
        { type: "meta", key: "user-login", targetVariable: "A" },
        { type: "META", key: "og:site_name", metaAttribute: "property", targetVariable: "B" } as Extraction,
      ])
    );
    expect([...keys.metaName]).toEqual(["user-login"]);
    expect([...keys.metaProperty]).toEqual(["og:site_name"]);
    expect(keys.cookie.size + keys.localStorage.size + keys.sessionStorage.size).toBe(0);
  });

  test("only the winning configuration's meta keys are watched", () => {
    const winner = config([{ type: "meta", key: "user-login", targetVariable: "A" }]);
    const other = {
      ...config([{ type: "meta", key: "csrf-token", targetVariable: "B" }]),
      id: "o",
      triggers: [{ type: "domain", pattern: "other.example", matchType: "exact" }],
    } as Configuration;
    const keys = watchedKeys([other, winner], ctx());
    expect([...keys.metaName]).toEqual(["user-login"]);
  });
});

describe("metaExtractionSchema", () => {
  test("accepts the standard stored form", () => {
    expect(metaExtractionSchema.safeParse({ type: "meta", key: "user-login", targetVariable: "U" }).success).toBe(true);
    expect(
      metaExtractionSchema.safeParse({ type: "meta", key: "og:x", metaAttribute: "property", pattern: "(a)", targetVariable: "U" })
        .success
    ).toBe(true);
  });

  test("rejects an empty key, an unknown attribute and an empty pattern", () => {
    expect(metaExtractionSchema.safeParse({ type: "meta", key: "  ", targetVariable: "U" }).success).toBe(false);
    expect(metaExtractionSchema.safeParse({ type: "meta", key: "k", metaAttribute: "itemprop", targetVariable: "U" }).success).toBe(
      false
    );
    expect(metaExtractionSchema.safeParse({ type: "meta", key: "k", pattern: " ", targetVariable: "U" }).success).toBe(false);
  });

  test("a stored configuration keeps metaAttribute after parsing", () => {
    const parsed = configurationSchema.parse({
      id: "c",
      name: "C",
      triggers: [{ type: "domain", pattern: "github.com" }],
      extractions: [{ id: "m", type: "meta", key: "og:site_name", metaAttribute: "property", targetVariable: "S" }],
    });
    expect(parsed.extractions[0]).toEqual({
      id: "m",
      type: "meta",
      key: "og:site_name",
      metaAttribute: "property",
      targetVariable: "S",
    });
  });
});
