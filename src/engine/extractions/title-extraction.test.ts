import { describe, expect, spyOn, test } from "bun:test";
import type { Configuration, Extraction } from "../../schema/configuration";
import { configurationSchema, extractionSchema } from "../../schema/configuration";
import {
  createPageDataReader,
  normalizeTitle,
  PAGE_TITLE_KEY,
  recordPageData,
  titleValue,
  type PageEvaluationContext,
} from "../context/page-context";
import { referencedKeys, watchedKeys } from "../pipeline/watched-keys";
import { evaluateTabContext } from "../tab-context/tab-context";
import { executeExtractions } from "./extraction-evaluator";

/** specs/02-extract/title/spec.md */

const GCP = "Dashboard – Payments Prod – Google Cloud console";
const GCP_CAPTURE = { pattern: "– (.+?) – Google Cloud console$", group: 1 };

const ctx = (title?: string): PageEvaluationContext => ({
  hostname: "gcp.labeler.test",
  pathname: "/",
  search: "",
  href: "https://gcp.labeler.test/",
  data: recordPageData(title === undefined ? {} : { title }),
});

const run = (ext: Omit<Extraction, "targetVariable"> & { targetVariable?: string }, title?: string) =>
  executeExtractions([{ targetVariable: "V", ...ext } as Extraction], ctx(title)).V;

describe("title extraction schema", () => {
  test("accepts the spec shape", () => {
    const parsed = extractionSchema.safeParse({
      id: "ext-project",
      type: "title",
      capture: GCP_CAPTURE,
      defaultValue: "unknown",
      targetVariable: "PROJECT",
    });
    expect(parsed.success).toBe(true);
  });

  test.each([["key", "x"], ["attribute", "name"], ["jsonPath", "a"], ["part", "href"]])(
    "rejects the field %s from other types",
    (field, value) => {
      expect(extractionSchema.safeParse({ type: "title", targetVariable: "T", [field]: value }).success).toBe(false);
    }
  );
});

describe("title extraction value", () => {
  test("reads the GCP project name with a capture", () => {
    expect(run({ type: "title", capture: GCP_CAPTURE }, GCP)).toBe("Payments Prod");
  });

  test("named capture group", () => {
    expect(
      run(
        { type: "title", capture: { pattern: "^[^|]+\\| [^|]+\\| (?<region>.+)$", group: "region" } },
        "Dashboard | EC2 | eu-west-1"
      )
    ).toBe("eu-west-1");
  });

  test("whole title, with ASCII whitespace collapsed", () => {
    expect(run({ type: "title" }, "  Home \t  –\n Acme  ")).toBe("Home – Acme");
  });

  test("non-ASCII spaces stay part of the title", () => {
    expect(run({ type: "title" }, "Home –　Acme")).toBe("Home –　Acme");
  });

  test("no title applies the default", () => {
    expect(run({ type: "title", defaultValue: "untitled" })).toBe("untitled");
  });

  test("an empty title is missing, not empty", () => {
    expect(run({ type: "title" }, "   ")).toBeUndefined();
    expect(run({ type: "title", defaultValue: "untitled" }, " \n ")).toBe("untitled");
  });

  test("a capture that does not match applies the default", () => {
    expect(run({ type: "title", capture: { pattern: "– (.+?) – Stripe" }, defaultValue: "unknown" }, "Loading…")).toBe(
      "unknown"
    );
  });

  test("an invalid pattern applies the default and never logs the title", () => {
    const warn = spyOn(console, "warn").mockImplementation(() => {});
    try {
      const title = "Home – jane.doe@example.com – Acme";
      expect(run({ type: "title", capture: { pattern: "(" }, defaultValue: "unknown" }, title)).toBe("unknown");
      for (const call of warn.mock.calls) {
        expect(JSON.stringify(call.map(String))).not.toContain("jane.doe@example.com");
      }
    } finally {
      warn.mockRestore();
    }
  });

  test("a context without a data reader gives the default", () => {
    const vars = executeExtractions([{ type: "title", targetVariable: "T", defaultValue: "d" }], {
      hostname: "a.test",
      pathname: "/",
      search: "",
    });
    expect(vars.T).toBe("d");
  });
});

describe("title page data reader", () => {
  test("normalizeTitle and titleValue follow document.title", () => {
    expect(normalizeTitle("  a \t b  ")).toBe("a b");
    expect(titleValue("   ")).toBeNull();
    expect(titleValue(undefined)).toBeNull();
    expect(titleValue(" x ")).toBe("x");
  });

  test("reads the title source once per reader and caches it", () => {
    let reads = 0;
    const reader = createPageDataReader({
      cookieString: () => "",
      localStorage: () => null,
      sessionStorage: () => null,
      title: () => {
        reads++;
        return " Home ";
      },
    });
    expect(reader.title()).toBe("Home");
    expect(reader.title()).toBe("Home");
    expect(reads).toBe(1);
    expect(reader.cached("title", PAGE_TITLE_KEY)).toBe("Home");
  });

  test("a title source that throws gives null", () => {
    const reader = createPageDataReader({
      cookieString: () => "",
      localStorage: () => null,
      sessionStorage: () => null,
      title: () => {
        throw new Error("boom");
      },
    });
    expect(reader.title()).toBeNull();
  });

  test("without a title source the title is missing", () => {
    const reader = createPageDataReader({ cookieString: () => "", localStorage: () => null, sessionStorage: () => null });
    expect(reader.title()).toBeNull();
  });
});

describe("title watched key", () => {
  const config = (extractions: Extraction[]): Configuration =>
    configurationSchema.parse({
      id: "c1",
      name: "GCP",
      triggers: [{ type: "host", pattern: "gcp.labeler.test" }],
      extractions,
    });

  test("a title extraction watches the page title", () => {
    const keys = referencedKeys(config([{ type: "title", targetVariable: "T" }]));
    expect([...keys.title]).toEqual([PAGE_TITLE_KEY]);
  });

  test("no title extraction, no title watch", () => {
    const keys = referencedKeys(config([{ type: "query", key: "project", targetVariable: "P" }]));
    expect(keys.title.size).toBe(0);
  });

  test("a configuration whose trigger does not match watches nothing", () => {
    const keys = watchedKeys([config([{ type: "title", targetVariable: "T" }])], {
      hostname: "other.labeler.test",
      pathname: "/",
      search: "",
      href: "https://other.labeler.test/",
    });
    expect(keys.title.size).toBe(0);
  });
});

describe("title in the Tab Context", () => {
  const draft = (extraction: Extraction) => ({
    triggers: [{ type: "host" as const, pattern: "gcp.labeler.test" }],
    extractions: [extraction],
  });

  test("shows the current value", () => {
    const res = evaluateTabContext(draft({ type: "title", capture: GCP_CAPTURE, targetVariable: "PROJECT" }), ctx(GCP), 1);
    expect(res.variables).toEqual([{ name: "PROJECT", state: "value", value: "Payments Prod" }]);
  });

  test("reason: the page has no title", () => {
    const res = evaluateTabContext(draft({ type: "title", capture: GCP_CAPTURE, targetVariable: "PROJECT" }), ctx(), 1);
    expect(res.variables?.[0]).toMatchObject({ state: "missing", reason: "The page has no title." });
  });

  test("reason: the pattern does not match", () => {
    const res = evaluateTabContext(
      draft({ type: "title", capture: GCP_CAPTURE, targetVariable: "PROJECT" }),
      ctx("Loading…"),
      1
    );
    expect(res.variables?.[0]).toMatchObject({
      state: "missing",
      reason: "The pattern does not match the page title.",
    });
  });
});
