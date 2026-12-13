import type { Page } from '@playwright/test';
import { test, expect, BASE_PORT } from './fixtures/extension';

/**
 * Regression tests for review findings on the Condition Workbench
 * (specs/06-user-interface/condition-workbench/spec.md, specs/06-user-interface/tab-context/spec.md).
 */

const STATE_SITE = `http://state.labeler.test:${BASE_PORT}/?clear=1&local.env=prod&local.role=viewer`;

async function openEditorWithTwoVariables(panel: Page): Promise<void> {
  await panel.click('[data-testid="btn-header-add"]');
  await panel.fill('[data-testid="input-config-name"]', 'Review Findings');
  await panel.fill('[data-testid="input-config-domain"]', 'state.labeler.test');

  await panel.click('[data-testid="btn-add-extraction"]');
  await panel.locator('[data-testid="extraction-row-source-0"]').selectOption('local-storage');
  await panel.fill('[data-testid="extraction-row-storageKey-0"]', 'env');
  await panel.fill('[data-testid="extraction-row-targetVariable-0"]', 'ENV');

  await panel.click('[data-testid="btn-add-extraction"]');
  await panel.locator('[data-testid="extraction-row-source-1"]').selectOption('local-storage');
  await panel.fill('[data-testid="extraction-row-storageKey-1"]', 'role');
  await panel.fill('[data-testid="extraction-row-targetVariable-1"]', 'ROLE');

  await panel.locator('[data-testid="select-action-type"]').selectOption('banner');
  await panel.fill('[data-testid="input-banner-text"]', 'BANNER');
}

/** Counts how often the Tab Context status goes back to "loading" during `ms`. */
async function countLoadingFlips(panel: Page, ms: number): Promise<number> {
  return panel.evaluate(
    (duration) =>
      new Promise<number>((resolve) => {
        let flips = 0;
        const observer = new MutationObserver(() => {
          const el = document.querySelector('[data-testid="tab-context-status"]');
          if (el?.getAttribute('data-state') === 'loading') flips++;
        });
        observer.observe(document.body, {
          subtree: true,
          childList: true,
          attributes: true,
          attributeFilter: ['data-state'],
        });
        setTimeout(() => {
          observer.disconnect();
          resolve(flips);
        }, duration);
      }),
    ms
  );
}

test.describe('Condition Workbench review findings', () => {
  test('Tab Context is read once and then stays ready while nothing changes', async ({ currentTab }) => {
    const { windowId } = await currentTab.openWindow(STATE_SITE);
    const panel = await currentTab.openSidePanel(windowId);
    await openEditorWithTwoVariables(panel);

    await panel.locator('[data-testid="btn-condition-only-when"]').click();
    const status = panel.locator('[data-testid="tab-context-status"]');
    await expect(status).toHaveAttribute('data-state', 'ready');

    expect(await countLoadingFlips(panel, 2500)).toBe(0);
    await panel.close();
  });

  test('A formula with a syntax error does not cause an update loop', async ({ currentTab }) => {
    const { windowId } = await currentTab.openWindow(STATE_SITE);
    const panel = await currentTab.openSidePanel(windowId);
    const errors: string[] = [];
    panel.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    panel.on('pageerror', (err) => errors.push(err.message));

    await openEditorWithTwoVariables(panel);
    await panel.locator('[data-testid="btn-condition-only-when"]').click();
    await panel.locator('[data-testid="tab-condition-formula"]').click();
    await panel.locator('[data-testid="input-action-predicate"]').fill("$ENV = 'prod'");
    await expect(panel.locator('[data-testid="condition-result"]')).toHaveAttribute('data-state', 'invalid');

    const status = panel.locator('[data-testid="tab-context-status"]');
    await expect(status).toHaveAttribute('data-state', 'ready');
    expect(await countLoadingFlips(panel, 2500)).toBe(0);
    expect(errors.filter((e) => /Maximum update depth/i.test(e))).toEqual([]);
    await panel.close();
  });

  test('Adding a third row to an "only one of these" join resets the join to "all of these"', async ({ currentTab }) => {
    const { windowId } = await currentTab.openWindow(STATE_SITE);
    const panel = await currentTab.openSidePanel(windowId);
    await openEditorWithTwoVariables(panel);

    await panel.locator('[data-testid="btn-condition-only-when"]').click();
    await panel.fill('[data-testid="input-condition-value-0"]', 'prod');
    await panel.click('[data-testid="btn-add-condition"]');
    await panel.locator('[data-testid="select-condition-variable-1"]').selectOption('ROLE');
    await panel.fill('[data-testid="input-condition-value-1"]', 'admin');
    await panel.locator('[data-testid="select-condition-join"]').selectOption('xor');

    await panel.click('[data-testid="btn-add-condition"]');
    await panel.fill('[data-testid="input-condition-value-2"]', 'staging');
    await expect(panel.locator('[data-testid="select-condition-join"]')).toHaveValue('and');

    await panel.locator('[data-testid="tab-condition-formula"]').click();
    const formula = await panel.locator('[data-testid="input-action-predicate"]').inputValue();
    expect(formula).not.toContain('xor');
    await expect(panel.locator('[data-testid="tab-condition-visual"]')).toBeEnabled();
    await panel.close();
  });

  test('An "is missing" row explains the result with its own "not" clause', async ({ currentTab }) => {
    const { windowId } = await currentTab.openWindow(STATE_SITE);
    const panel = await currentTab.openSidePanel(windowId);
    await openEditorWithTwoVariables(panel);

    await panel.click('[data-testid="btn-add-extraction"]');
    await panel.locator('[data-testid="extraction-row-source-2"]').selectOption('local-storage');
    await panel.fill('[data-testid="extraction-row-storageKey-2"]', 'debug');
    await panel.fill('[data-testid="extraction-row-targetVariable-2"]', 'DEBUG');

    await panel.locator('[data-testid="btn-condition-only-when"]').click();
    await panel.locator('[data-testid="select-condition-variable-0"]').selectOption('DEBUG');
    await panel.locator('[data-testid="select-condition-test-0"]').selectOption('is missing');

    const result = panel.locator('[data-testid="condition-result"]');
    await expect(result).toHaveAttribute('data-state', 'shows');
    await expect(result).toContainText('True: not defined $DEBUG');
    await expect(result).toContainText('$DEBUG is missing');
    await expect(result).not.toContainText('False');
    await panel.close();
  });
});
