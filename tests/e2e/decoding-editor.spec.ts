import { test, expect, BASE_PORT } from './fixtures/extension';

/**
 * Decoding steps (specs/03-transform/decoding/spec.md): a JWT from the query string is
 * decoded in the editor-built chain split -> split -> base64-decode and shown in a banner.
 */
const TOKEN = 'eyJhbGciOiJIUzI1NiJ9.eyJlbnYiOiJwcm9kIn0.c2ln'; // payload {"env":"prod"}

test.describe('Decoding steps in the editor', () => {
  test('a JWT payload is decoded by a split, split, base64-decode chain', async ({ page, context, extensionId }) => {
    const panel = await context.newPage();
    await panel.goto(`chrome-extension://${extensionId}/index.html`);
    await panel.click('[data-testid="btn-header-add"]');
    await panel.fill('[data-testid="input-config-name"]', 'JWT banner');
    await panel.fill('[data-testid="input-config-domain"]', 'app.labeler.test');

    await panel.click('[data-testid="btn-add-extraction"]');
    await panel.locator('[data-testid="extraction-row-source-0"]').selectOption('query');
    await panel.fill('[data-testid="extraction-row-queryKey-0"]', 'token');
    await panel.fill('[data-testid="extraction-row-targetVariable-0"]', 'TOKEN');

    const steps = panel.locator('[data-testid^="transformation-step-"]');
    const idOf = async (i: number) => ((await steps.nth(i).getAttribute('data-testid')) ?? '').replace('transformation-step-', '');

    await panel.click('[data-testid="btn-add-transformation"]');
    const a = await idOf(0);
    await panel.locator(`[data-testid="select-transformation-operation-${a}"]`).selectOption('split-take');
    await panel.fill(`[data-testid="input-transformation-delimiter-${a}"]`, '.');
    await panel.fill(`[data-testid="input-transformation-count-${a}"]`, '2');
    await panel.fill(`[data-testid="input-transformation-target-${a}"]`, 'PAYLOAD');

    await panel.click('[data-testid="btn-add-transformation"]');
    const b = await idOf(1);
    await panel.locator(`[data-testid="select-transformation-operation-${b}"]`).selectOption('split-take');
    await panel.fill(`[data-testid="input-transformation-delimiter-${b}"]`, '.');
    await panel.locator(`[data-testid="select-transformation-side-${b}"]`).selectOption('right');

    await panel.click('[data-testid="btn-add-transformation"]');
    const c = await idOf(2);
    await panel.locator(`[data-testid="select-transformation-operation-${c}"]`).selectOption('base64-decode');
    await expect(panel.locator(`[data-testid="note-transformation-base64-${c}"]`)).toContainText('not verified');
    await expect(panel.locator('[data-testid^="error-transformation-"]')).toHaveCount(0);

    await panel.locator('[data-testid="select-action-type"]').selectOption('banner');
    await panel.fill('[data-testid="input-banner-text"]', 'Claims {{$PAYLOAD}}');
    await panel.click('[data-testid="btn-save-config"]');
    await expect(panel.locator('[data-testid="view-add-config"]')).toHaveCount(0);

    await page.goto(`http://app.labeler.test:${BASE_PORT}/?token=${TOKEN}`);
    await expect(page.locator('[data-testid="indicator-banner-top"]')).toContainText('Claims {"env":"prod"}');
    // A token that is not valid Base64 clears the value: the banner shows no "undefined".
    await page.goto(`http://app.labeler.test:${BASE_PORT}/?token=a.%25%25.b`);
    await expect(page.locator('[data-testid="indicator-banner-top"]')).toHaveText(/Claims\s*$/);
    await panel.close();
  });
});
