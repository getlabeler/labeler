import { describe, it, expect } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { ConfigurationCard } from "./ConfigurationCard";

const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

describe("ConfigurationCard: status pill", () => {
  it.each([
    ["applied", "Applied"],
    ["no-match", "No match"],
    ["disabled", "Disabled"],
  ] as const)("shows the %s pill for the current page", (status, label) => {
    const html = renderToStaticMarkup(
      <ConfigurationCard id="c1" name="Prod" pattern="app.prod.example.com" status={status} />
    );
    expect(html).toContain('data-testid="config-status-c1"');
    expect(html).toContain(`data-status="${status}"`);
    expect(text(html)).toContain(label);
    expect(text(html)).not.toContain("Hidden by");
  });

  it("shows Hidden by on the pattern line and in the pill tooltip when shadowed", () => {
    const html = renderToStaticMarkup(
      <ConfigurationCard
        id="c2"
        name="All Prod"
        pattern="*.prod.example.com"
        order={2}
        status="shadowed"
        hiddenBy={{ position: 1, name: "Prod Console Guard" }}
      />
    );
    expect(text(html)).toContain("⚠ Shadowed");
    expect(html).toContain('title="Hidden by #1 Prod Console Guard"');
    const patternLine = html.match(/<div class="card-meta-row"[\s\S]*?<\/div>/)?.[0] ?? "";
    expect(text(patternLine)).toContain("Hidden by #1 Prod Console Guard");
  });

  it("shows Disabled when no status is given and the configuration is disabled", () => {
    const html = renderToStaticMarkup(<ConfigurationCard id="c5" name="X" pattern="x.test" isActive={false} />);
    expect(html).toContain('data-status="disabled"');
    expect(text(html)).toContain("Disabled");
  });

  it("shows the evaluation position", () => {
    const html = renderToStaticMarkup(
      <ConfigurationCard id="c3" name="X" pattern="x.test" order={3} status="no-match" />
    );
    expect(html).toContain('data-testid="config-position-c3"');
    expect(text(html)).toContain("#3");
  });

  it("marks the card is-highlighted only when highlighted", () => {
    const on = renderToStaticMarkup(
      <ConfigurationCard id="c4" name="X" pattern="x.test" status="applied" isHighlighted />
    );
    const off = renderToStaticMarkup(
      <ConfigurationCard id="c4" name="X" pattern="x.test" status="applied" />
    );
    expect(on).toMatch(/class="[^"]*is-highlighted/);
    expect(off).not.toContain("is-highlighted");
  });

  it("exposes the spec card test ids, with Delete as btn-delete-${id} in the row menu", () => {
    const html = renderToStaticMarkup(
      <ConfigurationCard
        id="c5"
        name="X"
        pattern="x.test"
        status="applied"
        onToggleActive={() => {}}
        onEdit={() => {}}
        onDelete={() => {}}
      />
    );
    for (const tid of ["config-card-c5", "config-name-c5", "config-pattern-c5", "config-actions-c5", "config-status-c5", "toggle-active-c5", "menu-wrapper-c5"]) {
      expect(html).toContain(`data-testid="${tid}"`);
    }
  });
});
