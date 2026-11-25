import { test, expect, FIREFOX_ADDON_ID } from './fixtures/extension';

/**
 * "Grant access" banner (meta repo .scratch/cross-browser ticket 06).
 * Firefox 127+ lets the user revoke Labeler's access to websites (`<all_urls>`). The side
 * panel then shows a banner with a "Grant access" button. Chrome grants access at install,
 * so the banner never shows there.
 *
 * Firefox accepts permissions.request only from a real user click, which the harness cannot
 * produce in an extension page. The test grants access the way the user does in the add-on
 * settings; unit tests (src/services/host-access.test.ts) cover the request itself.
 */

const banner = `document.querySelector('[data-testid="banner-host-access"]')`;
const manageButton = `document.querySelector('[data-testid="btn-header-manage"]')`;

test.describe('Host access banner', () => {
  test('does not show when the extension has access to all websites', async ({ openExtensionPage }) => {
    const panel = await openExtensionPage('index.html');
    await expect.poll(() => panel.evaluate<boolean>(`!!${manageButton}`)).toBe(true);
    // The permission check is asynchronous: give it time to finish before asserting absence.
    await new Promise((r) => setTimeout(r, 500));
    expect(await panel.evaluate<boolean>(`!!${banner}`)).toBe(false);
  });

});

test.describe('Host access banner (Firefox: revocable access)', () => {
  test.skip(({ browserTarget }) => browserTarget !== 'firefox', 'Only Firefox lets the user revoke required host access');

  test('shows when access is revoked and hides when access is granted again', async ({
    openExtensionPage,
    firefoxExtension,
  }) => {
    const panel = await openExtensionPage('index.html');
    await expect.poll(() => panel.evaluate<boolean>(`!!${manageButton}`)).toBe(true);
    expect(await panel.evaluate<boolean>(`!!${banner}`)).toBe(false);

    await firefoxExtension.background(`chrome.permissions.remove({ origins: ['<all_urls>'] })`);
    await expect.poll(() => panel.evaluate<boolean>(`!!${banner}`)).toBe(true);
    expect(
      await panel.evaluate<string>(`document.querySelector('[data-testid="btn-grant-host-access"]').textContent`)
    ).toBe('Grant access');

    await firefoxExtension.grantHostAccessAsUser(FIREFOX_ADDON_ID);
    await expect.poll(() => panel.evaluate<boolean>(`!!${banner}`)).toBe(false);
  });
});
