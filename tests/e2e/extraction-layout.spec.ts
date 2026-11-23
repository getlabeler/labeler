import type { Locator } from '@playwright/test';
import { test, expect } from './fixtures/extension';

/** Asserts that each field sits on its own line: fully below the previous one, never side by side. */
async function expectStackedVertically(fields: Locator[]) {
  const boxes = [];
  for (const field of fields) {
    await expect(field).toBeVisible();
    const box = await field.boundingBox();
    expect(box).not.toBeNull();
    boxes.push(box!);
  }
  for (let i = 1; i < boxes.length; i++) {
    expect(boxes[i].y).toBeGreaterThanOrEqual(boxes[i - 1].y + boxes[i - 1].height);
  }
}

test.describe('Stage 2: Extractions layout in the side panel', () => {
  test('puts every extraction field on its own line for each source', async ({ context, extensionId }) => {
    const panel = await context.newPage();
    // Typical side panel width.
    await panel.setViewportSize({ width: 360, height: 900 });
    await panel.goto(`chrome-extension://${extensionId}/index.html`);

    await panel.click('[data-testid="btn-header-add"]');
    await expect(panel.locator('[data-testid="view-add-config"]')).toBeVisible();
    await panel.click('[data-testid="btn-add-extraction"]');

    const row = panel.locator('[data-testid="extraction-row-0"]');
    const source = row.locator('[data-testid="extraction-row-source-0"]');
    const target = row.locator('[data-testid="extraction-row-targetVariable-0"]');
    const fallback = row.locator('[data-testid="extraction-row-defaultValue-0"]');

    // Domain source, including the SUBDOMAIN_N index input.
    await source.selectOption('domain');
    const level = row.locator('[data-testid="extraction-row-subdomain-0"]');
    await level.selectOption('SUBDOMAIN_N');
    await expectStackedVertically([
      source,
      level,
      row.locator('[data-testid="extraction-row-subdomainIndex-0"]'),
      target,
      fallback,
    ]);

    await source.selectOption('path');
    await expectStackedVertically([source, row.locator('[data-testid="extraction-row-path-0"]'), target, fallback]);

    await source.selectOption('query');
    await expectStackedVertically([source, row.locator('[data-testid="extraction-row-queryKey-0"]'), target, fallback]);

    await source.selectOption('hash');
    await expectStackedVertically([source, row.locator('[data-testid="extraction-row-hashKey-0"]'), target, fallback]);
  });
});
