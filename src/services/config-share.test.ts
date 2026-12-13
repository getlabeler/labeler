import { describe, it, expect } from "bun:test";
import type { Configuration } from "../schema/configuration";
import { NEWER_SCHEMA_VERSION_ERROR } from "../schema/parse";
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

const NOW = new Date("2026-12-12T10:00:00.000Z");

const conf = (id: string, name: string, pattern: string, extra: Partial<Configuration> = {}): Configuration => ({
  id,
  name,
  enabled: true,
  triggers: [{ type: "host", pattern }],
  ...extra,
});

const PROD = conf("cfg-prod", "Production Console Guard", "*.prod.acme.example", {
  extractions: [{ id: "x1", type: "cookie", key: "acme_role", targetVariable: "ROLE" }],
  transformations: [{ id: "t1", operation: "to-upper", sourceVariable: "ROLE" }],
  actions: [
    { id: "a1", type: "banner", text: "PRODUCTION · {{$ROLE}}", position: "top" },
    { id: "a2", type: "page-border", width: 4, color: "#dc2626" },
  ],
});

const STORED = [
  PROD,
  conf("cfg-staging", "Staging cluster", "staging.acme.internal"),
  conf("cfg-local", "Local dev", "localhost", { enabled: false }),
];

const expectError = async (text: string, message: string) => {
  const result = await parseSharedConfiguration(text);
  expect(result.ok).toBe(false);
  if (!result.ok) expect(result.error).toContain(message);
};

describe("share: content", () => {
  it("builds the v1 envelope with exactly one configuration and the configuration name", () => {
    const file = buildShareFile(PROD, NOW);
    expect(file.configurations).toEqual([PROD]);
    expect(file.metadata).toEqual({ name: "Production Console Guard", updatedAt: NOW.toISOString() });
    expect(file.schemaVersion).toBe(1);
  });

  it("writes formatted JSON that the full import accepts", () => {
    const json = serializeShareJson(PROD, NOW);
    expect(json).toContain('\n  "schemaVersion": 1');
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
  it("accepts a share code, a v1 JSON envelope, and a single bare configuration object", async () => {
    const inputs = [
      await buildShareCode(PROD, NOW),
      serializeShareJson(PROD, NOW),
      JSON.stringify(PROD),
    ];
    for (const input of inputs) {
      const result = await parseSharedConfiguration(input);
      expect(result).toEqual({ ok: true, configuration: PROD, warnings: [] });
    }
  });

  it("rejects bare arrays, legacy labels keys, and unknown properties", async () => {
    await expectError(JSON.stringify([PROD]), PASTE_ERRORS.noConfiguration);
    await expectError(JSON.stringify({ labels: [PROD] }), PASTE_ERRORS.noConfiguration);
    await expectError(JSON.stringify({ ...PROD, secretNote: "x" }), PASTE_ERRORS.invalid);
  });

  it("gives each error of spec rule 10", async () => {
    await expectError("labeler1:%%%", "not complete or not valid");
    await expectError("labeler2:abc", "from a newer Labeler");
    await expectError(JSON.stringify({ schemaVersion: 2, configurations: [] }), NEWER_SCHEMA_VERSION_ERROR);
    await expectError('{ "configurations": [unclosed', "The JSON is not valid");
    await expectError('{ "foo": 1 }', "No configuration found");
    await expectError(JSON.stringify({ schemaVersion: 1, configurations: [] }), "No configuration found");
    await expectError(JSON.stringify({ schemaVersion: 1, configurations: [PROD, STORED[1]] }), manyConfigurationsError(2));
    await expectError(
      JSON.stringify({ schemaVersion: 1, configurations: [{ id: "x", name: "", triggers: [{ type: "host", pattern: "a.test" }] }] }),
      PASTE_ERRORS.invalid
    );
    await expectError("x".repeat(1024 * 1024 + 1), "maximum size limit of 1 MB");
  });

  it("allows Layer 2 warnings (such as invalid predicate) while blocking on Layer 2 errors", async () => {
    const withPredWarn = conf("w", "Warn", "a.test", {
      actions: [{ type: "banner", text: "HI", predicate: "$UNDECLARED == 'x'" }],
    });
    const okRes = await parseSharedConfiguration(JSON.stringify(withPredWarn));
    expect(okRes.ok).toBe(true);
    if (okRes.ok) expect(okRes.warnings).toHaveLength(1);

    const withBadTpl = conf("e", "Err", "a.test", {
      actions: [{ type: "banner", text: "{{$UNDECLARED}}" }],
    });
    await expectError(JSON.stringify(withBadTpl), PASTE_ERRORS.invalid);
  });
});

describe("paste anywhere: detection", () => {
  it("opens for a share code, v1 envelope, and single bare configuration object", async () => {
    expect(looksLikeSharedConfiguration(await buildShareCode(PROD, NOW))).toBe(true);
    expect(looksLikeSharedConfiguration("labeler1:%%%")).toBe(true);
    expect(looksLikeSharedConfiguration(serializeShareJson(PROD, NOW))).toBe(true);
    expect(looksLikeSharedConfiguration(JSON.stringify(PROD))).toBe(true);
    expect(looksLikeSharedConfiguration(JSON.stringify({ schemaVersion: 2, configurations: [PROD] }))).toBe(true);
  });

  it("ignores other text, bare arrays, and legacy payloads", () => {
    for (const text of [
      "hello world",
      "",
      '{"foo":1}',
      "[1,2]",
      JSON.stringify([PROD]),
      JSON.stringify({ labels: [PROD] }),
      "{ not json",
      "labeler2:abc",
      "https://example.com",
    ]) {
      expect(looksLikeSharedConfiguration(text)).toBe(false);
    }
  });
});

describe("paste: pageDataReads & review", () => {
  it("names cookie, local-storage, session-storage, and meta reads with optional JSON path", () => {
    const c = conf("c", "C", "a.test", {
      extractions: [
        { type: "cookie", key: "acme_role", targetVariable: "R" },
        { type: "local-storage", key: "session", jsonPath: "user.tenant", targetVariable: "T" },
        { type: "session-storage", key: "env", targetVariable: "E" },
        { type: "meta", key: "aws-account", jsonPath: "id", targetVariable: "M" },
        { type: "subdomain", index: 1, targetVariable: "S" },
        { type: "query", key: "q", targetVariable: "Q" },
      ],
    });
    expect(pageDataReads(c)).toEqual([
      "cookie: acme_role",
      "local-storage: session (user.tenant)",
      "session-storage: env",
      "meta: aws-account (id)",
    ]);
  });

  it("is enabled by default only when enabled !== false and reads no page data", () => {
    expect(reviewSharedConfiguration(PROD, [], null).enableByDefault).toBe(false);
    expect(reviewSharedConfiguration(STORED[1], [], null).enableByDefault).toBe(true);
    expect(reviewSharedConfiguration(STORED[2], [], null).enableByDefault).toBe(false);
    expect(reviewSharedConfiguration(conf("default-on", "Default On", "x.test", { enabled: undefined }), [], null).enableByDefault).toBe(true);
  });

  it("notes when a stored configuration has the same id", () => {
    const copy = { ...STORED[1] };
    const review = reviewSharedConfiguration(copy, [STORED[1]], null);
    expect(review.sameId).toBe(
      'You already have this configuration as #1 "Staging cluster". The shared one is added as a separate configuration.'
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
