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

  it("shows its own no-results message, not the empty state, when search matches nothing", () => {
    const html = renderToStaticMarkup(<ManagementView configurations={[prod, allProd]} url={URL} searchQuery="zzz" />);
    expect(html).toContain('data-testid="search-no-results"');
    expect(text(html)).toContain("No configurations match your search.");
    expect(html).not.toContain('data-testid="empty-state"');
    expect(html).not.toContain('data-testid="btn-empty-add"');
  });

  describe("reordering", () => {
    const staging = conf("config-staging", "Staging", "app.staging.example.com");
    const three = [prod, allProd, staging];
    const tag = (html: string, id: string) => html.match(new RegExp(`<[a-z]+[^>]*data-testid="${id}"[^>]*>`))?.[0] ?? null;
    const cardOrder = (html: string) =>
      [...html.matchAll(/data-testid="config-card-([^"]+)"/g)].map((m) => m[1]);

    it("gives each card a grip keyed by the configuration id", () => {
      const html = renderToStaticMarkup(<ManagementView configurations={three} url={URL} searchQuery="" />);
      for (const c of three) {
        const grip = tag(html, `config-drag-handle-${c.id}`);
        expect(grip).not.toBeNull();
        expect(grip).not.toContain("disabled");
      }
      expect(html).toContain('data-testid="config-reorder-status"');
    });

    it("disables every grip while search text is present", () => {
      const html = renderToStaticMarkup(<ManagementView configurations={three} url={URL} searchQuery="prod" />);
      expect(tag(html, "config-drag-handle-config-all-prod")).toContain('disabled=""');
      expect(tag(html, "config-drag-handle-config-prod-console")).toContain('disabled=""');
      expect(html).toContain('data-testid="hint-reorder-disabled"');
    });

    it("disables every grip while the search text is not empty, even when it is only spaces", () => {
      const html = renderToStaticMarkup(<ManagementView configurations={three} url={URL} searchQuery="  " />);
      // Spaces filter nothing, but reordering stays disabled.
      expect(cardOrder(html)).toEqual(three.map((c) => c.id));
      expect(tag(html, "config-drag-handle-config-all-prod")).toContain('disabled=""');
      expect(html).toContain('data-testid="hint-reorder-disabled"');
    });

    it("previews positions and statuses in the lifted order", () => {
      const lifted = {
        lift: {
          key: "config-all-prod",
          originKeys: ["config-prod-console", "config-all-prod", "config-staging"],
          order: ["config-all-prod", "config-prod-console", "config-staging"],
        },
        drag: null,
        announcement: "",
      };
      const html = renderToStaticMarkup(
        <ManagementView configurations={three} url={URL} searchQuery="" initialReorderState={lifted} />
      );
      expect(cardOrder(html)).toEqual(["config-all-prod", "config-prod-console", "config-staging"]);
      expect(status(html, "config-all-prod")).toBe("applied");
      expect(status(html, "config-prod-console")).toBe("shadowed");
      expect(text(card(html, "config-all-prod"))).toContain("#1");
      expect(text(card(html, "config-prod-console"))).toContain("#2");
      expect(text(card(html, "config-prod-console"))).toContain("Hidden by #1 All Prod");
      expect(html).toContain('data-testid="btn-move-up-config-config-all-prod"');
    });
  });
});
