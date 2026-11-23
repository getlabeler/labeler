import { test, expect, BASE_PORT } from './fixtures/extension';

/**
 * Action predicates (specs/04-action/predicates/spec.md): an action runs only when its
 * predicate is true. A missing variable is equal to no string, so `!=` is true for it.
 */

const config = {
  id: 'predicate-gating',
  name: 'Predicate gating',
  triggers: [{ type: 'domain', pattern: 'app.labeler.test' }],
  extractions: [{ type: 'query', targetVariable: 'ROLE', paramKey: 'role' }],
  actions: [
    { type: 'banner', position: 'top', color: '#b91c1c', content: 'ADMIN SESSION', predicate: "$ROLE == 'admin'" },
    { type: 'banner', position: 'bottom', color: '#2563eb', content: 'READ ONLY', predicate: "$ROLE != 'admin'" },
    { type: 'tab_title', mode: 'prefix', text: '[ADMIN] ', predicate: "defined $ROLE and $ROLE == 'admin'" },
  ],
};

const SITE = `http://app.labeler.test:${BASE_PORT}/`;

test.describe('Action predicates gate actions on the page', () => {
  test('admin role shows only the admin banner and the admin tab title', async ({ page, seedConfigurations }) => {
    await seedConfigurations([config]);
    await page.goto(`${SITE}?role=admin`);

    await expect(page.locator('[data-testid="indicator-banner-top"]')).toContainText('ADMIN SESSION');
    await expect(page.locator('[data-testid="indicator-banner-bottom"]')).toHaveCount(0);
    await expect(page).toHaveTitle(/^\[ADMIN\] /);
  });

  test('a missing role shows only the read-only banner', async ({ page, seedConfigurations }) => {
    await seedConfigurations([config]);
    await page.goto(SITE);

    await expect(page.locator('[data-testid="indicator-banner-bottom"]')).toContainText('READ ONLY');
    await expect(page.locator('[data-testid="indicator-banner-top"]')).toHaveCount(0);
    await expect(page).not.toHaveTitle(/\[ADMIN\]/);
  });
});
