import { describe, it, expect } from "bun:test";
import type { Configuration } from "../schema/configuration";
import {
  SHARE_CODE_PREFIX,
  PASTE_ERRORS,
  buildShareCode,
  buildShareFile,
  decodeShareCode,
  encodeShareCode,
  looksLikeSharedConfiguration,
  manyConfigurationsError,
  pageDataReads,
  parseSharedConfiguration,
  pasteSuccessMessage,
  reviewSharedConfiguration,
  serializeShareJson,
  shareFileName,
} from "./config-share";
import { parseConfigurationImport } from "./config-transfer";

const NOW = new Date("2026-12-08T10:00:00.000Z");

const conf = (id: string, name: string, pattern: string, extra: Partial<Configuration> = {}): Configuration =>
  ({
    id,
    name,
    isActive: true,
    triggers: [{ type: "domain", pattern, matchType: "exact" }],
    extractions: [],
    transformations: [],
    actions: [],
    ...extra,
  }) as unknown as Configuration;

const PROD = conf("cfg-prod", "Production Console Guard", "*.prod.acme.example", {
  extractions: [{ id: "x1", type: "cookie", key: "acme_role", targetVariable: "ROLE" }],
  transformations: [{ id: "t1", operation: "to-upper", sourceVariable: "ROLE" }],
  actions: [
    { type: "banner", text: "PRODUCTION · {{$ROLE}}", position: "top" },
    { type: "page_border", width: "4px", color: "#dc2626" },
  ],
} as unknown as Partial<Configuration>);

const STORED = [
  PROD,
  conf("cfg-staging", "Staging cluster", "staging.acme.internal"),
  conf("cfg-local", "Local dev", "localhost", { isActive: false }),
];

const expectError = async (text: string, message: string) => {
  const result = await parseSharedConfiguration(text);
  expect(result.ok).toBe(false);
  if (!result.ok) expect(result.error).toContain(message);
};

describe("share: content", () => {
  it("builds the envelope with exactly one configuration and the configuration name", () => {
    const file = buildShareFile(PROD, NOW);
    expect(file.configurations).toEqual([PROD]);
    expect(file.metadata).toEqual({ name: "Production Console Guard", updatedAt: NOW.toISOString() });
    expect(file.version).toBe("1.0.0");
  });

  it("writes formatted JSON that the full import accepts", () => {
    const json = serializeShareJson(PROD, NOW);
    expect(json).toContain('\n  "version": "1.0.0"');
    expect(json.endsWith("}\n")).toBe(true);
    const imported = parseConfigurationImport(json);
    expect(imported.ok).toBe(true);
    if (imported.ok) expect(imported.configurations).toEqual([PROD]);
  });
});

describe("share: file name", () => {
  it.each([
    ["Production Console Guard", "labeler-production-console-guard.json"],
    ["  --Grafana (prod) !! ", "labeler-grafana-prod.json"],
    ["ÄÖÜ", "labeler-configuration.json"],
    ["", "labeler-configuration.json"],
  ])("%p → %p", (name, expected) => {
    expect(shareFileName(name)).toBe(expected);
  });

  it("cuts the slug to 60 characters without a trailing dash", () => {
    const name = `${"a".repeat(59)} b`;
    expect(shareFileName(name)).toBe(`labeler-${"a".repeat(59)}.json`);
    expect(shareFileName("x".repeat(100))).toBe(`labeler-${"x".repeat(60)}.json`);
  });
});

describe("share code", () => {
  it("starts with labeler1: and uses only the base64url alphabet without padding", async () => {
    const code = await buildShareCode(PROD, NOW);
    expect(code.startsWith(SHARE_CODE_PREFIX)).toBe(true);
    expect(code.slice(SHARE_CODE_PREFIX.length)).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  it("round-trips any UTF-8 text", async () => {
    const text = JSON.stringify({ name: "Prüfung · 本番 🚨", n: "x".repeat(5000) });
    const decoded = await decodeShareCode(await encodeShareCode(text));
    expect(decoded).toEqual({ ok: true, text });
  });

  it("is shorter than the minified JSON for a typical configuration", async () => {
    const code = await buildShareCode(PROD, NOW);
    expect(code.length).toBeLessThan(JSON.stringify(buildShareFile(PROD, NOW)).length);
  });

  it("ignores spaces and line breaks inside the code and accepts = padding", async () => {
    const code = await encodeShareCode('{"a":1}');
    const payload = code.slice(SHARE_CODE_PREFIX.length);
    const wrapped = `  ${SHARE_CODE_PREFIX}${payload.slice(0, 3)}\n ${payload.slice(3)}${"=".repeat((4 - (payload.length % 4)) % 4)}  `;
    expect(await decodeShareCode(wrapped)).toEqual({ ok: true, text: '{"a":1}' });
  });

  it("rejects a cut code, bad characters and an unknown version", async () => {
    const code = await encodeShareCode(JSON.stringify(buildShareFile(PROD, NOW)));
    expect(await decodeShareCode(code.slice(0, code.length - 12))).toEqual({ ok: false, error: PASTE_ERRORS.badCode });
    expect(await decodeShareCode("labeler1:%%%")).toEqual({ ok: false, error: PASTE_ERRORS.badCode });
    expect(await decodeShareCode("labeler1:")).toEqual({ ok: false, error: PASTE_ERRORS.badCode });
    expect(await decodeShareCode("labeler2:abc")).toEqual({ ok: false, error: PASTE_ERRORS.newerCode });
  });

  it("stops at the size limit when a small code expands to more than 1 MB", async () => {
    const code = await encodeShareCode(" ".repeat(2 * 1024 * 1024));
    expect(code.length).toBeLessThan(10_000);
    expect(await decodeShareCode(code)).toEqual({ ok: false, error: PASTE_ERRORS.tooLarge });
  });
});

describe("paste: parse", () => {
  it("accepts a share code, the JSON envelope, a bare array, a labels key and a single object", async () => {
    const inputs = [
      await buildShareCode(PROD, NOW),
      serializeShareJson(PROD, NOW),
      JSON.stringify([PROD]),
      JSON.stringify({ labels: [PROD] }),
      JSON.stringify(PROD),
    ];
    for (const input of inputs) {
      const result = await parseSharedConfiguration(input);
      expect(result).toEqual({ ok: true, configuration: PROD });
    }
  });

  it("gives each error of spec rule 10", async () => {
    await expectError("labeler1:%%%", "not complete or not valid");
    await expectError("labeler2:abc", "from a newer Labeler");
    await expectError('{ "configurations": [unclosed', "The JSON is not valid");
    await expectError('{ "foo": 1 }', "No configuration found");
    await expectError("[]", "No configuration found");
    await expectError(JSON.stringify([PROD, STORED[1]]), manyConfigurationsError(2));
    await expectError(JSON.stringify({ configurations: [{ id: "x", name: "" }] }), PASTE_ERRORS.invalid);
    await expectError("x".repeat(1024 * 1024 + 1), "maximum size limit of 1 MB");
  });

  it("lists the schema errors of an invalid configuration", async () => {
    const result = await parseSharedConfiguration(JSON.stringify({ configurations: [{ id: "x", name: "", triggers: [] }] }));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBe(PASTE_ERRORS.invalid);
      expect(result.details.length).toBeGreaterThan(0);
    }
  });
});

describe("paste anywhere: detection", () => {
  it("opens for a share code and for JSON with a configuration", async () => {
    expect(looksLikeSharedConfiguration(await buildShareCode(PROD, NOW))).toBe(true);
    expect(looksLikeSharedConfiguration("labeler1:%%%")).toBe(true);
    expect(looksLikeSharedConfiguration(serializeShareJson(PROD, NOW))).toBe(true);
    expect(looksLikeSharedConfiguration(JSON.stringify(PROD))).toBe(true);
    expect(looksLikeSharedConfiguration(JSON.stringify([PROD, PROD]))).toBe(true);
  });

  it("ignores other text", () => {
    for (const text of ["hello world", "", '{"foo":1}', "[1,2]", "{ not json", "labeler2:abc", "https://example.com"]) {
      expect(looksLikeSharedConfiguration(text)).toBe(false);
    }
  });
});

describe("paste: review", () => {
  it("lists triggers, page data reads, actions and the enable default", () => {
    const review = reviewSharedConfiguration(PROD, [], null);
    expect(review.name).toBe("Production Console Guard");
    expect(review.triggers).toEqual(["*.prod.acme.example"]);
    expect(review.reads).toEqual(["cookie: acme_role"]);
    expect(review.actions).toEqual(["Top Banner", "Page Border"]);
    expect(review.readsPageData).toBe(true);
    expect(review.enableByDefault).toBe(false);
  });

  it("names storage reads with the JSON path and legacy source fields", () => {
    const c = conf("c", "C", "a.test", {
      extractions: [
        { type: "localStorage", key: "session", jsonPath: "user.tenant", targetVariable: "T" },
        { source: "sessionStorage", paramKey: "env", targetVariable: "E" },
        { type: "domain", sourceVariable: "SUBDOMAIN_1", targetVariable: "S" },
        { type: "query_parameter", key: "q", targetVariable: "Q" },
      ],
    } as unknown as Partial<Configuration>);
    expect(pageDataReads(c)).toEqual(["localStorage: session (user.tenant)", "sessionStorage: env"]);
  });

  it("is enabled by default only when it is enabled and reads no page data", () => {
    expect(reviewSharedConfiguration(STORED[1], [], null).enableByDefault).toBe(true);
    expect(reviewSharedConfiguration(STORED[2], [], null).enableByDefault).toBe(false);
  });

  it("evaluates the configuration as added at the end", () => {
    const grafana = conf("g", "Grafana", "grafana.acme.example");
    expect(reviewSharedConfiguration(grafana, STORED, "https://grafana.acme.example/d").tab).toBe("Would apply here");
    const shadowed = conf("s", "Shadowed", "app.prod.acme.example");
    expect(reviewSharedConfiguration(shadowed, STORED, "https://app.prod.acme.example/").tab).toBe(
      'Matches, but #1 "Production Console Guard" applies first',
    );
    expect(reviewSharedConfiguration(grafana, STORED, "https://other.example/").tab).toBe("Does not match this tab");
    expect(reviewSharedConfiguration(grafana, STORED, null).tab).toBe("Does not match this tab");
  });

  it("evaluates a disabled shared configuration as enabled", () => {
    const off = conf("o", "Off", "off.example", { isActive: false });
    expect(reviewSharedConfiguration(off, [], "https://off.example/").tab).toBe("Would apply here");
  });

  it("is not hidden by the stored configuration with the same id", () => {
    const copy = { ...STORED[1] };
    const review = reviewSharedConfiguration(copy, [STORED[1]], "https://staging.acme.internal/");
    expect(review.tab).toBe('Matches, but #1 "Staging cluster" applies first');
    expect(review.sameId).toBe(
      'You already have this configuration as #1 "Staging cluster". The shared one is added as a separate configuration.',
    );
    expect(reviewSharedConfiguration(conf("new", "New", "x.test"), STORED, null).sameId).toBeNull();
  });
});

describe("paste: success message", () => {
  it("names the position and the disabled state", () => {
    expect(pasteSuccessMessage("Grafana prod", 4, true)).toBe('Added "Grafana prod" as #4');
    expect(pasteSuccessMessage("Billing admin", 4, false)).toBe('Added "Billing admin" as #4 (disabled)');
  });
});

describe("round trip", () => {
  it("gives a configuration equal to the original from the code and from the JSON", async () => {
    for (const text of [await buildShareCode(PROD), serializeShareJson(PROD)]) {
      const result = await parseSharedConfiguration(text);
      expect(result.ok).toBe(true);
      if (result.ok) expect(result.configuration).toEqual(PROD);
    }
  });
});

describe("code review findings", () => {
  // Finding 2: legacy rules and legacy banner content also read page data.
  it("counts legacy rule and banner reads as page data", () => {
    const legacyRules = conf("r", "Rules", "x.example", {
      triggers: [],
      rules: [{ dataSource: "cookie", accessor: "session", operator: "=", value: "1" }],
    } as unknown as Partial<Configuration>);
    const review = reviewSharedConfiguration(legacyRules, [], null);
    expect(review.reads).toEqual(["cookie: session"]);
    expect(review.readsPageData).toBe(true);
    expect(review.enableByDefault).toBe(false);

    const legacyBanner = conf("b", "Banner", "x.example", {
      uiLabels: { banners: [{ content: { type: "template", template: "Tenant {{localStorage.tenant}}" } }] },
    } as unknown as Partial<Configuration>);
    expect(pageDataReads(legacyBanner)).toEqual(["localStorage: tenant"]);
  });

  // Finding 3: paste anywhere must also open for the legacy labels form.
  it("opens paste anywhere for a legacy labels item without triggers", () => {
    const label = {
      id: "l1",
      name: "Legacy",
      rules: [{ dataSource: "hostname", accessor: "", operator: "equals", value: "x.example" }],
      uiLabels: { banners: [] },
    };
    expect(looksLikeSharedConfiguration(JSON.stringify({ labels: [label] }))).toBe(true);
  });
});

describe("Antigravity review findings", () => {
  // Finding 3: a legacy `enabled: false` disables a configuration as `isActive: false` does.
  it("treats legacy enabled: false as disabled, and evaluates the tab as if enabled", async () => {
    const parsed = await parseSharedConfiguration(
      JSON.stringify({ id: "e", name: "Legacy off", enabled: false, triggers: [{ type: "domain", pattern: "off.example", matchType: "exact" }] }),
    );
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const review = reviewSharedConfiguration(parsed.configuration, [], "https://off.example/");
    expect(review.enableByDefault).toBe(false);
    expect(review.tab).toBe("Would apply here");
  });

  // Finding 6: paste anywhere opens for a configurations item without a triggers key.
  it("opens paste anywhere for a configurations item without triggers", () => {
    expect(looksLikeSharedConfiguration(JSON.stringify({ configurations: [{ id: "c1", name: "Draft", actions: [] }] }))).toBe(true);
    expect(looksLikeSharedConfiguration(JSON.stringify([{ id: "c1", name: "Draft" }]))).toBe(true);
  });

  // Finding 10: shared content holds no unknown stored properties (spec rule 3).
  it("drops unknown properties when the stored item is parsed", async () => {
    const result = await parseSharedConfiguration(JSON.stringify({ ...PROD, secretNote: "x", lastValue: "admin" }));
    expect(result.ok).toBe(true);
    if (result.ok) expect(JSON.stringify(buildShareFile(result.configuration))).not.toContain("admin");
  });
});
