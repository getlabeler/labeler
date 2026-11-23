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
