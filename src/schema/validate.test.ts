import { describe, expect, test } from "bun:test";
import type { Configuration } from "./configuration";
import { validateBundle, validateConfiguration } from "./validate";

const baseConfig = (overrides: Partial<Configuration> = {}): Configuration => ({
  id: "cfg-1",
  name: "Production Guard",
  triggers: [{ type: "host", pattern: "prod.example.com" }],
  extractions: [
    { id: "e1", type: "subdomain", index: 1, targetVariable: "REGION" },
    { id: "e2", type: "cookie", key: "role", targetVariable: "ROLE" },
  ],
  transformations: [
    { id: "t1", operation: "to-upper", sourceVariable: "REGION" },
  ],
  actions: [
    { id: "a1", type: "banner", text: "PROD · {{$REGION}}", position: "top", positionMode: "push-content" },
    { id: "a2", type: "page-border", color: "#dc2626", width: 4, style: "dashed", predicate: "$ROLE == 'admin'" },
  ],
  ...overrides,
});

describe("Layer 2 semantic validation (validateConfiguration & validateBundle)", () => {
  test("passes a valid v1 configuration with zero errors and zero warnings", () => {
    const res = validateConfiguration(baseConfig());
    expect(res.ok).toBe(true);
    expect(res.errors).toEqual([]);
    expect(res.warnings).toEqual([]);
  });

  test("Error: duplicate configuration.id across a bundle", () => {
    const res = validateBundle([baseConfig({ id: "dup" }), baseConfig({ id: "dup", name: "Second" })]);
    expect(res.ok).toBe(false);
    expect(res.errors).toHaveLength(1);
    expect(res.errors[0]).toMatchObject({
      path: ["configurations", 1, "id"],
      severity: "error",
    });
    expect(res.errors[0].message).toContain('"dup"');
  });

  test("Error: duplicate transformation.id within a configuration", () => {
    const res = validateConfiguration(
      baseConfig({
        transformations: [
          { id: "t1", operation: "trim", sourceVariable: "REGION" },
          { id: "t1", operation: "to-upper", sourceVariable: "REGION" },
        ],
      })
    );
    expect(res.ok).toBe(false);
    expect(res.errors).toContainEqual(
      expect.objectContaining({
        path: ["transformations", 1, "id"],
        severity: "error",
      })
    );
  });

  test("Error: duplicate extraction targetVariable within a configuration", () => {
    const res = validateConfiguration(
      baseConfig({
        extractions: [
          { type: "cookie", key: "a", targetVariable: "ROLE" },
          { type: "local-storage", key: "b", targetVariable: "ROLE" },
        ],
      })
    );
    expect(res.ok).toBe(false);
    expect(res.errors).toContainEqual(
      expect.objectContaining({
        path: ["extractions", 1, "targetVariable"],
        severity: "error",
      })
    );
  });

  test("Error: invalid RE2 regex in regex trigger, extraction capture, and regex-replace", () => {
    const res = validateConfiguration(
      baseConfig({
        triggers: [{ type: "regex", pattern: "(?=lookahead)" }],
        extractions: [
          { type: "url", part: "pathname", targetVariable: "REGION", capture: { pattern: "[unclosed" } },
          { type: "cookie", key: "role", targetVariable: "ROLE" },
        ],
        transformations: [
          { id: "t1", operation: "regex-replace", sourceVariable: "REGION", pattern: "(?<=behind)", flags: "g" },
        ],
      })
    );
    expect(res.ok).toBe(false);
    expect(res.errors.map((e) => e.path)).toEqual([
      ["triggers", 0, "pattern"],
      ["extractions", 0, "capture", "pattern"],
      ["transformations", 0, "pattern"],
    ]);
  });

  test("Error: duplicate flags in regex-replace", () => {
    const res = validateConfiguration(
      baseConfig({
        transformations: [
          { id: "t1", operation: "regex-replace", sourceVariable: "REGION", pattern: "a", flags: "gg" },
        ],
      })
    );
    expect(res.ok).toBe(false);
    expect(res.errors).toContainEqual(
      expect.objectContaining({
        path: ["transformations", 0, "flags"],
        severity: "error",
      })
    );
  });

  test("Error: banner.positionMode set when position is bottom", () => {
    const res = validateConfiguration(
      baseConfig({
        actions: [
          { type: "banner", position: "bottom", positionMode: "fixed-overlay", text: "BOTTOM" },
        ],
      })
    );
    expect(res.ok).toBe(false);
    expect(res.errors).toContainEqual(
      expect.objectContaining({
        path: ["actions", 0, "positionMode"],
        severity: "error",
      })
    );
  });

  test("Error: invalid or undeclared {{...}} template token in action text", () => {
    const res = validateConfiguration(
      baseConfig({
        actions: [
          { type: "banner", text: "{{hostname}} · {{$UNKNOWN}} · {{REGION}}" },
          { type: "browser-tab", text: "{{$REGION}} {{cookie.x}}" },
        ],
      })
    );
    expect(res.ok).toBe(false);
    expect(res.errors).toHaveLength(4);
    expect(res.errors.every((e) => e.severity === "error")).toBe(true);
    expect(res.errors[0].path).toEqual(["actions", 0, "text"]);
    expect(res.errors[3].path).toEqual(["actions", 1, "text"]);
  });

  test("recognizes transformation targetVariable outputs as declared variables for actions", () => {
    const res = validateConfiguration(
      baseConfig({
        transformations: [
          { id: "t1", operation: "coalesce", sourceVariable: "REGION", others: ["ROLE"], targetVariable: "DISPLAY" },
        ],
        actions: [
          { type: "banner", text: "{{$DISPLAY}}", predicate: "$DISPLAY != ''" },
        ],
      })
    );
    expect(res.ok).toBe(true);
    expect(res.errors).toEqual([]);
    expect(res.warnings).toEqual([]);
  });

  test("Warning (non-blocking): invalid or undeclared action predicate", () => {
    const res = validateConfiguration(
      baseConfig({
        actions: [
          { type: "banner", text: "PROD", predicate: "$UNDECLARED == 'prod'" },
          { type: "page-border", predicate: "$REGION ==" },
        ],
      })
    );
    expect(res.ok).toBe(true);
    expect(res.errors).toEqual([]);
    expect(res.warnings).toHaveLength(2);
    expect(res.warnings[0]).toMatchObject({ path: ["actions", 0, "predicate"], severity: "warning" });
    expect(res.warnings[1]).toMatchObject({ path: ["actions", 1, "predicate"], severity: "warning" });
  });

  test("Warning (non-blocking): bare $NAME outside {{ }} matching a declared variable", () => {
    const res = validateConfiguration(
      baseConfig({
        actions: [
          { type: "banner", text: "PROD $REGION cost $USD" },
        ],
      })
    );
    expect(res.ok).toBe(true);
    expect(res.errors).toEqual([]);
    expect(res.warnings).toHaveLength(1);
    expect(res.warnings[0]).toMatchObject({ path: ["actions", 0, "text"], severity: "warning" });
    expect(res.warnings[0].message).toContain("$REGION");
  });

  test("Warning (non-blocking): host trigger starting with *. and includeSubdomains: true", () => {
    const res = validateConfiguration(
      baseConfig({
        triggers: [{ type: "host", pattern: "*.example.com", includeSubdomains: true }],
      })
    );
    expect(res.ok).toBe(true);
    expect(res.warnings).toContainEqual(
      expect.objectContaining({
        path: ["triggers", 0, "includeSubdomains"],
        severity: "warning",
      })
    );
  });

  test("Warning (non-blocking): transformation referencing an undeclared sourceVariable or coalesce other", () => {
    const res = validateConfiguration(
      baseConfig({
        transformations: [
          { id: "t1", operation: "to-upper", sourceVariable: "MISSING" },
          { id: "t2", operation: "coalesce", sourceVariable: "REGION", others: ["ALSO_MISSING"] },
        ],
      })
    );
    expect(res.ok).toBe(true);
    expect(res.warnings).toHaveLength(2);
    expect(res.warnings[0]).toMatchObject({ path: ["transformations", 0, "sourceVariable"], severity: "warning" });
    expect(res.warnings[1]).toMatchObject({ path: ["transformations", 1, "others", 0], severity: "warning" });
  });

  test("Bug 7: inspects trailing regex flags after a duplicate flag instead of breaking early", () => {
    const res = validateConfiguration(
      baseConfig({
        transformations: [
          { id: "t1", operation: "regex-replace", sourceVariable: "REGION", pattern: "a", flags: "ggx" },
        ],
      })
    );
    expect(res.ok).toBe(false);
    expect(res.errors).toContainEqual(
      expect.objectContaining({ path: ["transformations", 0, "flags"], severity: "error" })
    );
    expect(res.errors).toContainEqual(
      expect.objectContaining({ path: ["transformations", 0, "pattern"], severity: "error" })
    );
  });

  test("Bug 12: warns on host trigger starting with *. and includeSubdomains: true even with leading whitespace", () => {
    const res = validateConfiguration({
      id: "c1",
      name: "T",
      triggers: [{ type: "host", pattern: " *.example.com", includeSubdomains: true }],
    });
    expect(res.ok).toBe(true);
    expect(res.warnings).toContainEqual(
      expect.objectContaining({
        path: ["triggers", 0, "includeSubdomains"],
        severity: "warning",
      })
    );
  });
});
