import { describe, expect, test } from "bun:test";
import { configurationSchema } from "../../schema/configuration";
import { getActiveBanners, resolveTabActions, urlContextFromUrl } from "./pipeline-evaluator";
import { resolveVariables } from "./variable-resolution";
import type { PageEvaluationContext } from "../context/page-context";
import { actionPredicatePasses } from "../predicates";

/**
 * Worked example (specs/03-transform/lookup-table/spec.md rule 6 and scenario
 * "Apex and unknown subdomains receive the production cue").
 */
const config = configurationSchema.parse({
  id: "envs",
  name: "example.com environments",
  triggers: [{ type: "domain", pattern: "*.example.com", matchType: "subdomain", includeApex: true }],
  extractions: [{ type: "domain", sourceVariable: "SUBDOMAIN_1", targetVariable: "ENV_CODE" }],
  transformations: [
    { id: "t1", operation: "lookup", sourceVariable: "ENV_CODE", targetVariable: "ENV", map: { dev: "DEV", qa: "QA", staging: "STAGING" }, default: "PROD" },
  ],
  actions: [
    { type: "banner", position: "top", color: "#2E7D32", content: "{{$ENV}} environment", predicate: "$ENV != 'PROD'" },
    { type: "page_border", color: "#B71C1C", width: "6px", predicate: "$ENV == 'PROD'" },
    { type: "tab_title", mode: "prefix", text: "[{{$ENV}}] " },
  ],
});

const cases: Array<[string, string, string]> = [
  ["https://dev.example.com", "DEV", "banner"],
  ["https://example.com", "PROD", "border"],
  ["https://www.example.com", "PROD", "border"],
  ["https://admin.example.com", "PROD", "border"],
  ["https://dev.example.com:8443", "DEV", "banner"],
  ["https://example.com:8443", "PROD", "border"],
];

describe("worked example: subdomain environments", () => {
  for (const [url, env, indicator] of cases) {
    test(`${url} -> ${env}, ${indicator} only`, () => {
      const ctx = urlContextFromUrl(`${url}/`) as PageEvaluationContext;
      expect(resolveVariables(config, ctx).ENV).toBe(env);
      const shown = getActiveBanners([config], ctx);
      expect(shown).toHaveLength(1);
      if (indicator === "banner") {
        expect(shown[0].banner.type).toBe("top_banner");
        expect(shown[0].text).toBe(`${env} environment`);
      } else {
        expect(shown[0].banner.type).toBe("page_border");
        expect(shown[0].banner.color).toBe("#B71C1C");
        expect(shown[0].banner.bannerSize).toBe("6px");
      }
      expect(resolveTabActions(config, ctx)[0].text).toBe(`[${env}] `);
    });
  }
  test("the apex has a missing subdomain (undefined, not ''), and the lookup default applies", () => {
    const vars = resolveVariables(config, urlContextFromUrl("https://example.com/") as PageEvaluationContext);
    expect("ENV_CODE" in vars).toBe(true);
    expect(vars.ENV_CODE).toBeUndefined();
    expect(vars.ENV).toBe("PROD");
    // Missing, not empty: predicates can tell the difference.
    expect(actionPredicatePasses("not defined $ENV_CODE", config, vars)).toBe(true);
    expect(actionPredicatePasses("$ENV_CODE == ''", config, vars)).toBe(false);
    expect(actionPredicatePasses("$ENV_CODE != 'dev'", config, vars)).toBe(true);
  });
  test("IP hosts never match the trigger: no indicator at all", () => {
    for (const url of ["http://127.0.0.1:8080/", "http://10.0.0.5/"]) {
      expect(getActiveBanners([config], urlContextFromUrl(url) as PageEvaluationContext)).toEqual([]);
    }
  });
});
