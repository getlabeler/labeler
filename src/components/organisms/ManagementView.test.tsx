import { describe, it, expect } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { ManagementView } from "./ManagementView";
import type { Configuration } from "../../schema";

const conf = (id: string, name: string, pattern: string, extra: Partial<Configuration> = {}): Configuration =>
  ({
    id,
    name,
    isActive: true,
    triggers: pattern.startsWith("*.")
      ? [{ type: "domain", pattern: pattern.slice(2), matchType: "subdomain" }]
      : [{ type: "domain", pattern, matchType: "exact" }],
    extractions: [],
    transformations: [],
    actions: [],
    ...extra,
  }) as unknown as Configuration;

const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const card = (html: string, id: string) =>
  html.match(new RegExp(`<div class="[^"]*" data-testid="config-card-${id}"[\\s\\S]*?data-testid="config-actions-${id}"`))?.[0] ?? "";
const status = (html: string, id: string) =>
  html.match(new RegExp(`data-testid="config-status-${id}" data-status="([^"]+)"`))?.[1];

const prod = conf("config-prod-console", "Prod Console Guard", "app.prod.example.com");
const allProd = conf("config-all-prod", "All Prod", "*.prod.example.com");
const URL = "https://app.prod.example.com/";

describe("ManagementView", () => {
  it("shows each card's status for the current page and Hidden by on shadowed cards", () => {
    const html = renderToStaticMarkup(<ManagementView configurations={[prod, allProd]} url={URL} searchQuery="" />);
    expect(html).toContain('data-testid="view-manage"');
    expect(html).toContain('data-testid="config-list"');
    expect(status(html, "config-prod-console")).toBe("applied");
    expect(status(html, "config-all-prod")).toBe("shadowed");
    expect(text(card(html, "config-all-prod"))).toContain("Hidden by #1 Prod Console Guard");
  });

  it("shows Disabled for a disabled configuration and lets the next one apply", () => {
    const html = renderToStaticMarkup(
      <ManagementView configurations={[{ ...prod, isActive: false }, allProd]} url={URL} searchQuery="" />
    );
    expect(status(html, "config-prod-console")).toBe("disabled");
    expect(status(html, "config-all-prod")).toBe("applied");
  });

  it("shows No match for every enabled card when the page is unknown", () => {
    const html = renderToStaticMarkup(<ManagementView configurations={[prod, allProd]} url={null} searchQuery="" />);
    expect(status(html, "config-prod-console")).toBe("no-match");
    expect(status(html, "config-all-prod")).toBe("no-match");
  });

  it("filters by search text but keeps evaluation positions and statuses from the full list", () => {
    const html = renderToStaticMarkup(<ManagementView configurations={[prod, allProd]} url={URL} searchQuery="All" />);
    expect(html).not.toContain('data-testid="config-card-config-prod-console"');
    expect(html).toContain('data-testid="config-card-config-all-prod"');
    expect(status(html, "config-all-prod")).toBe("shadowed");
    expect(text(card(html, "config-all-prod"))).toContain("#2");
  });

  it("filters by trigger pattern", () => {
    const html = renderToStaticMarkup(
      <ManagementView configurations={[prod, allProd]} url={URL} searchQuery="app.prod.example" />
    );
    expect(html).toContain('data-testid="config-card-config-prod-console"');
    expect(html).not.toContain('data-testid="config-card-config-all-prod"');
  });

  it("shows Clear search to reorder only while search text is present", () => {
    const withSearch = renderToStaticMarkup(
      <ManagementView configurations={[prod, allProd]} url={URL} searchQuery="All" />
    );
    expect(withSearch).toContain('data-testid="hint-reorder-disabled"');
    expect(text(withSearch)).toContain("Clear search to reorder");
    const without = renderToStaticMarkup(<ManagementView configurations={[prod, allProd]} url={URL} searchQuery="" />);
    expect(without).not.toContain('data-testid="hint-reorder-disabled"');
  });

  it("highlights only the requested card", () => {
    const html = renderToStaticMarkup(
      <ManagementView configurations={[prod, allProd]} url={URL} searchQuery="" highlightId="config-all-prod" />
    );
    expect(card(html, "config-all-prod")).toMatch(/class="[^"]*is-highlighted/);
    expect(card(html, "config-prod-console")).not.toContain("is-highlighted");
  });

  it("shows the empty state with an Add button when nothing is stored", () => {
    const html = renderToStaticMarkup(<ManagementView configurations={[]} url={URL} searchQuery="" />);
    expect(html).toContain('data-testid="empty-state"');
    expect(html).toContain('data-testid="btn-empty-add"');
    expect(html).not.toContain('data-testid="config-list"');
  });
});
