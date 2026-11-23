import { describe, it, expect } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { CurrentTabView } from "./CurrentTabView";
import type { Configuration } from "../../schema";

const conf = (
  id: string,
  name: string,
  patterns: string[],
  extra: Partial<Configuration> = {}
): Configuration =>
  ({
    id,
    name,
    isActive: true,
    triggers: patterns.map((pattern) => ({ type: "domain", pattern, matchType: "exact" })),
    extractions: [],
    transformations: [],
    actions: [],
    ...extra,
  }) as unknown as Configuration;

const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

describe("CurrentTabView: Applied section", () => {
  const configs = [
    conf("config-staging", "Staging", ["app.staging.example.com"]),
    conf("config-prod-console", "Prod Console Guard", ["app.prod.example.com", "a.test", "b.test"], {
      actions: [
        { type: "page_border", color: "red", width: "4px" },
        { type: "banner", position: "top", content: "PROD" },
      ] as Configuration["actions"],
    }),
  ];

  it("shows the applied configuration's position, name, first pattern with +N more, and action summary", () => {
    const html = renderToStaticMarkup(
      <CurrentTabView configurations={configs} url="https://app.prod.example.com/dashboard" />
    );
    expect(html).toContain('data-testid="view-current-tab"');
    expect(html).toContain('data-testid="section-applied"');
    expect(html).toContain('data-testid="applied-config-card"');
    expect(html).not.toContain('data-testid="applied-empty"');
    const t = text(html);
    expect(t).toContain("#2");
    expect(t).toContain("Prod Console Guard");
    expect(t).toContain("app.prod.example.com");
    expect(t).toContain("+2 more");
    expect(t).toContain("2 actions");
    expect(html).toContain('data-testid="action-chip-border"');
    expect(html).toContain('data-testid="action-chip-banner"');
  });

  it("omits +N more when the configuration has one trigger", () => {
    const html = renderToStaticMarkup(
      <CurrentTabView configurations={configs} url="https://app.staging.example.com/" />
    );
    const t = text(html);
    expect(t).toContain("#1");
    expect(t).toContain("Staging");
    expect(t).not.toContain("more");
    expect(t).toContain("0 actions");
  });

  it("shows the empty state when no configuration applies", () => {
    const html = renderToStaticMarkup(
      <CurrentTabView configurations={configs} url="https://unrelated.example.org/" />
    );
    expect(html).toContain('data-testid="applied-empty"');
    expect(html).not.toContain('data-testid="applied-config-card"');
    expect(text(html)).toContain("No configuration applies to this page");
  });

  it.each([null, "chrome://extensions/", "chrome://newtab/", "not a url"])(
    "shows the empty state for a page without an evaluable web URL (%p)",
    (url) => {
      const html = renderToStaticMarkup(<CurrentTabView configurations={configs} url={url} />);
      expect(html).toContain('data-testid="applied-empty"');
    }
  );

  it("does not apply a disabled configuration", () => {
    const html = renderToStaticMarkup(
      <CurrentTabView
        configurations={[conf("off", "Off", ["app.prod.example.com"], { isActive: false })]}
        url="https://app.prod.example.com/"
      />
    );
    expect(html).toContain('data-testid="applied-empty"');
  });
});

const spec = [
  conf("config-prod-console", "Prod Console Guard", ["app.prod.example.com"]),
  conf("config-all-prod", "All Prod", ["*.prod.example.com"], {
    triggers: [{ type: "domain", pattern: "prod.example.com", matchType: "subdomain" }] as Configuration["triggers"],
  }),
  conf("config-staging", "Staging", ["app.staging.example.com"]),
  conf("config-old-prod", "Old prod rule", ["app.prod.example.com"], { isActive: false }),
];
const PROD = "https://app.prod.example.com/dashboard";

const order = (html: string, ids: string[]) =>
  ids.map((id) => html.indexOf(`data-testid="${id}"`));

describe("CurrentTabView: Shadowed warning", () => {
  it("renders sections in the order applied, shadowed, all configurations", () => {
    const html = renderToStaticMarkup(<CurrentTabView configurations={spec} url={PROD} />);
    const idx = order(html, ["section-applied", "section-shadowed", "section-all-configurations"]);
    expect(idx.every((i) => i >= 0)).toBe(true);
    expect([...idx].sort((a, b) => a - b)).toEqual(idx);
  });

  it("shows the count and one item per shadowed configuration with Hidden by and Manage order", () => {
    const html = renderToStaticMarkup(<CurrentTabView configurations={spec} url={PROD} />);
    const section = html.slice(html.indexOf('data-testid="section-shadowed"'), html.indexOf('data-testid="section-all-configurations"'));
    const t = text(section);
    expect(t).toContain("⚠ 1 configuration matches this page but is hidden");
    expect(section).toContain('data-testid="shadowed-item-config-all-prod"');
    expect(t).toContain("#2");
    expect(t).toContain("All Prod");
    expect(t).toContain("Hidden by #1 Prod Console Guard");
    expect(section).toContain('data-testid="btn-shadowed-manage-config-all-prod"');
    expect(t).toContain("Manage order");
    expect(section).not.toContain("shadowed-item-config-old-prod");
    expect(section).not.toContain("shadowed-item-config-staging");
  });

  it("uses the plural heading for several shadowed configurations", () => {
    const html = renderToStaticMarkup(
      <CurrentTabView
        configurations={[spec[0], spec[1], conf("dup", "Dup", ["app.prod.example.com"])]}
        url={PROD}
      />
    );
    expect(text(html)).toContain("⚠ 2 configurations match this page but are hidden");
  });

  it.each(["https://app.staging.example.com/", "https://unrelated.example.org/"])(
    "omits the section when nothing is shadowed (%s)",
    (url) => {
      const html = renderToStaticMarkup(<CurrentTabView configurations={spec} url={url} />);
      expect(html).not.toContain('data-testid="section-shadowed"');
    }
  );
});

describe("CurrentTabView: All Configurations", () => {
  it("lists every configuration in order with position, name, pattern and status, including disabled ones", () => {
    const html = renderToStaticMarkup(<CurrentTabView configurations={spec} url={PROD} />);
    const idx = order(html, spec.map((c) => `all-config-row-${c.id}`));
    expect(idx.every((i) => i >= 0)).toBe(true);
    expect([...idx].sort((a, b) => a - b)).toEqual(idx);

    const row = (id: string) => {
      const start = html.indexOf(`data-testid="all-config-row-${id}"`);
      return text(html.slice(start, html.indexOf("</button>", start)));
    };
    expect(row("config-prod-console")).toContain("#1");
    expect(row("config-prod-console")).toContain("app.prod.example.com");
    expect(row("config-prod-console")).toContain("Applied");
    expect(row("config-all-prod")).toContain("#2");
    expect(row("config-all-prod")).toContain("⚠ Shadowed");
    expect(row("config-all-prod")).toContain("Hidden by #1 Prod Console Guard");
    expect(row("config-staging")).toContain("No match");
    expect(row("config-old-prod")).toContain("#4");
    expect(row("config-old-prod")).toContain("Old prod rule");
    expect(row("config-old-prod")).toContain("Disabled");
    expect(html).toContain('title="Hidden by #1 Prod Console Guard"');
  });

  it("is read-only: no delete, reorder or enable controls", () => {
    const html = renderToStaticMarkup(<CurrentTabView configurations={spec} url={PROD} />);
    const section = html.slice(html.indexOf('data-testid="section-all-configurations"'));
    expect(section).not.toMatch(/btn-delete|toggle-|btn-move|drag|reorder/);
  });

  it("shows the empty state with an add button when no configurations are stored", () => {
    const html = renderToStaticMarkup(<CurrentTabView configurations={[]} url={PROD} />);
    const section = html.slice(html.indexOf('data-testid="section-all-configurations"'));
    expect(section).toContain('data-testid="empty-state"');
    expect(section).toContain('data-testid="btn-empty-add"');
    expect(text(section)).toContain("+ Add Configuration");
  });
});
