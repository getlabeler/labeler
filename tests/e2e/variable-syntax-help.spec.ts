import type { Page } from '@playwright/test';
import { test, expect, BASE_PORT, LIBRARY_KEY } from './fixtures/extension';

/**
 * Specification 06.6: Action Variable Syntax Help & Quick-Insert Chips
 * (specs/06-user-interface/variable-syntax-help/spec.md).
 */

type StoredAction = Record<string, unknown> & { type: string; text?: string };
type StoredConfig = { name: string; actions: StoredAction[] };

const $ = (id: string) => `[data-testid="${id}"]`;

async function openAddConfigForm(panel: Page): Promise<void> {
  await panel.click($('btn-header-add'));
  await expect(panel.locator($('view-add-config'))).toBeVisible();
}

async function ensureActionEditorOpen(panel: Page): Promise<void> {
  const select = panel.locator($('select-action-type'));
  if (!(await select.isVisible())) {
    await panel.click($('btn-add-action'));
  }
  await expect(select).toBeVisible();
}

async function addExtraction(
  panel: Page,
  index: number,
  options: { source: 'query' | 'local-storage'; key: string; targetVariable: string },
): Promise<void> {
  await panel.click($('btn-add-extraction'));
  await panel.locator($(`extraction-row-source-${index}`)).selectOption(options.source);
  if (options.source === 'query') {
    await panel.fill($(`extraction-row-queryKey-${index}`), options.key);
  } else {
    await panel.fill($(`extraction-row-storageKey-${index}`), options.key);
  }
  await panel.fill($(`extraction-row-targetVariable-${index}`), options.targetVariable);
}

async function storedConfigs(page: Page): Promise<StoredConfig[]> {
  return page.evaluate(
    (key) =>
      new Promise<StoredConfig[]>((resolve) =>
        chrome.storage.local.get(key, (res) =>
          resolve(((res[key] as { configurations?: StoredConfig[] } | undefined)?.configurations) || []),
        ),
      ),
    LIBRARY_KEY,
  );
}

test.describe('Specification 06.6: Action Variable Syntax Help & Quick-Insert Chips', () => {
  test('Scenario 1: Variable syntax help appears closed by default on every interpolated action text field and resets on action type change', async ({
    context,
    extensionId,
  }) => {
    const panel = await context.newPage();
    await panel.goto(`chrome-extension://${extensionId}/index.html`);
    await openAddConfigForm(panel);
    await ensureActionEditorOpen(panel);

    const coveredActions = [
      { selectValue: 'banner', inputTestId: 'input-banner-text', label: 'banner' },
      { selectValue: 'browser-tab', inputTestId: 'input-tab-text', label: 'browser-tab' },
      { selectValue: 'corner-badge', inputTestId: 'input-badge-text', label: 'corner-badge' },
      { selectValue: 'diagonal-banner', inputTestId: 'input-diagonal-text', label: 'diagonal-banner' },
    ] as const;

    for (const action of coveredActions) {
      await test.step(`check action type ${action.label}`, async () => {
        await panel.selectOption($('select-action-type'), action.selectValue);
        await expect(panel.locator($(action.inputTestId))).toBeVisible();

        const trigger = panel.locator($('btn-variable-syntax-help'));
        await expect(trigger).toBeVisible();
        await expect(trigger).toHaveAttribute('type', 'button');
        await expect(trigger).toHaveAccessibleName('Variable syntax help');
        await expect(trigger).toHaveAttribute('aria-expanded', 'false');
        await expect(panel.locator($('tooltip-variable-syntax'))).not.toBeVisible();
      });
    }

    // Pin tooltip open on banner, then switch action type -> tooltip must reset to closed (§1.3).
    await panel.selectOption($('select-action-type'), 'banner');
    await panel.click($('btn-variable-syntax-help'));
    await expect(panel.locator($('tooltip-variable-syntax'))).toBeVisible();
    await expect(panel.locator($('btn-variable-syntax-help'))).toHaveAttribute('aria-expanded', 'true');

    await panel.selectOption($('select-action-type'), 'browser-tab');
    await expect(panel.locator($('tooltip-variable-syntax'))).not.toBeVisible();
    await expect(panel.locator($('btn-variable-syntax-help'))).toHaveAttribute('aria-expanded', 'false');

    // Pin tooltip open on browser-tab, then switch to corner-badge -> tooltip must also reset to closed.
    await panel.click($('btn-variable-syntax-help'));
    await expect(panel.locator($('tooltip-variable-syntax'))).toBeVisible();
    await panel.selectOption($('select-action-type'), 'corner-badge');
    await expect(panel.locator($('tooltip-variable-syntax'))).not.toBeVisible();
    await expect(panel.locator($('btn-variable-syntax-help'))).toHaveAttribute('aria-expanded', 'false');

    await panel.close();
  });

  test('Scenario 2: Variable syntax help and chips do not appear on Page Border', async ({ context, extensionId }) => {
    const panel = await context.newPage();
    await panel.goto(`chrome-extension://${extensionId}/index.html`);
    await openAddConfigForm(panel);

    // Verify with 0 variables first.
    await ensureActionEditorOpen(panel);
    await panel.selectOption($('select-action-type'), 'page-border');
    await expect(panel.locator($('btn-variable-syntax-help'))).toHaveCount(0);
    await expect(panel.locator($('action-variable-chips'))).toHaveCount(0);
    await expect(panel.locator($('tooltip-variable-syntax'))).toHaveCount(0);

    // Even when a variable is declared, page_border still has neither trigger nor chips.
    await addExtraction(panel, 0, { source: 'query', key: 'env', targetVariable: 'ENV' });
    await expect(panel.locator($('btn-variable-syntax-help'))).toHaveCount(0);
    await expect(panel.locator($('action-variable-chips'))).toHaveCount(0);

    await panel.close();
  });

  test('Scenario 3: Hover, grace delay, click pin, Escape, outside click, and keyboard focus control the tooltip without submitting the form', async ({
    context,
    extensionId,
  }) => {
    const panel = await context.newPage();
    await panel.goto(`chrome-extension://${extensionId}/index.html`);
    await openAddConfigForm(panel);
    await panel.fill($('input-config-name'), 'Tooltip Interactions');
    await panel.fill($('input-config-domain'), 'app.labeler.test');
    await addExtraction(panel, 0, { source: 'query', key: 'env', targetVariable: 'ENV' });

    await ensureActionEditorOpen(panel);
    await panel.selectOption($('select-action-type'), 'banner');

    const trigger = panel.locator($('btn-variable-syntax-help'));
    const tooltip = panel.locator($('tooltip-variable-syntax'));
    const outsideTarget = panel.locator($('input-config-name'));

    // Closed by default
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await expect(tooltip).not.toBeVisible();

    // 1. Hover opens tooltip with ARIA attributes and exact required content.
    await trigger.hover();
    await expect(tooltip).toBeVisible();
    await expect(tooltip).toHaveAttribute('role', 'tooltip');
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');
    const tooltipId = await tooltip.getAttribute('id');
    expect(tooltipId).toBeTruthy();
    await expect(trigger).toHaveAttribute('aria-describedby', tooltipId!);

    await expect(tooltip).toContainText('Insert variable values');
    await expect(tooltip).toContainText('{{$VAR}}');
    await expect(tooltip).toContainText('Wrap any variable name in {{$NAME}} to insert its live value into this text.');
    await expect(tooltip).toContainText('{{$NAME}}');
    await expect(tooltip).toContainText('Missing variables show as blank');
    await expect(tooltip).toContainText('$NAME without braces');

    // 2. Moving pointer away closes unpinned tooltip after grace delay.
    await outsideTarget.hover();
    await expect(tooltip).not.toBeVisible({ timeout: 1000 });
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');

    // 3. Hover then click pins tooltip open (must not immediately close); moving pointer away keeps it visible.
    await trigger.hover();
    await expect(tooltip).toBeVisible();
    await trigger.click();
    await expect(tooltip).toBeVisible();
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');
    await expect(panel.locator($('view-add-config'))).toBeVisible();

    await outsideTarget.hover();
    // Wait past the 200 ms hover grace delay to confirm it stays pinned.
    await panel.waitForTimeout(350);
    await expect(tooltip).toBeVisible();
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');

    // 4. Pressing Escape closes tooltip without closing view-add-config and returns focus to trigger.
    await panel.keyboard.press('Escape');
    await expect(tooltip).not.toBeVisible();
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await expect(panel.locator($('view-add-config'))).toBeVisible();
    await expect(trigger).toBeFocused();

    // 5. Clicking trigger pins open; clicking outside closes pinned tooltip.
    await trigger.click();
    await expect(tooltip).toBeVisible();
    await outsideTarget.click();
    await expect(tooltip).not.toBeVisible();
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');

    // 6. Clicking trigger a second time toggles pinned state off.
    await trigger.click();
    await expect(tooltip).toBeVisible();
    await trigger.click();
    await expect(tooltip).not.toBeVisible();

    // 7. Keyboard focus opens tooltip; moving focus outside closes it (unpinned),
    // and focus order follows trigger -> text input -> quick-insert chip (§1.9).
    await outsideTarget.click();
    await trigger.focus();
    await expect(tooltip).toBeVisible();
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');

    await panel.keyboard.press('Tab');
    await expect(panel.locator($('input-banner-text'))).toBeFocused();
    await expect(tooltip).not.toBeVisible();
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');

    await panel.keyboard.press('Tab');
    await expect(panel.locator($('btn-insert-action-variable-ENV'))).toBeFocused();

    // Clicking trigger or chip never submits the form.
    await panel.locator($('btn-insert-action-variable-ENV')).click();
    await expect(panel.locator($('view-add-config'))).toBeVisible();
    expect(await storedConfigs(panel)).toHaveLength(0);

    await panel.close();
  });

  test('Scenario 4: Tooltip shows empty-state guidance and hides chips when no variables are declared', async ({
    context,
    extensionId,
  }) => {
    const panel = await context.newPage();
    await panel.goto(`chrome-extension://${extensionId}/index.html`);
    await openAddConfigForm(panel);

    await expect(panel.locator($('badge-transformations-count'))).toHaveText('0 Configured');
    await ensureActionEditorOpen(panel);
    await panel.selectOption($('select-action-type'), 'banner');

    await expect(panel.locator($('action-variable-chips'))).toHaveCount(0);

    await panel.click($('btn-variable-syntax-help'));
    const tooltip = panel.locator($('tooltip-variable-syntax'));
    await expect(tooltip).toBeVisible();
    await expect(tooltip).toContainText('Add an extraction in Stage 2 to declare variables first.');
    await expect(tooltip).not.toContainText('Missing variables show as blank');

    await panel.close();
  });

  test('Scenario 5: Clicking a quick-insert chip inserts literal token at caret, returns focus, updates live preview, and saves literal token', async ({
    currentTab,
  }) => {
    const stateUrl = `http://state.labeler.test:${BASE_PORT}/?clear=1&local.env=prod&local.role=admin`;
    const { page: sitePage, windowId } = await currentTab.openWindow(stateUrl);
    await expect(sitePage.getByTestId('seed-status')).toHaveText('applied', { timeout: 5000 });

    const panel = await currentTab.openSidePanel(windowId);
    await openAddConfigForm(panel);
    await panel.fill($('input-config-name'), 'Banner Chip Insert');
    await panel.fill($('input-config-domain'), 'state.labeler.test');

    await addExtraction(panel, 0, { source: 'local-storage', key: 'env', targetVariable: 'ENV' });
    await addExtraction(panel, 1, { source: 'local-storage', key: 'role', targetVariable: 'ROLE' });

    await ensureActionEditorOpen(panel);
    await panel.selectOption($('select-action-type'), 'banner');

    // Wait for Tab Context to become ready if status indicator is shown, or verify via preview below.
    const status = panel.locator($('tab-context-status'));
    if ((await status.count()) > 0) {
      await expect(status).toHaveAttribute('data-state', 'ready', { timeout: 5000 });
    }

    // Verify chips container, ordering, labels, and accessible names.
    const chipsContainer = panel.locator($('action-variable-chips'));
    await expect(chipsContainer).toBeVisible();
    await expect(chipsContainer).toContainText('Insert:');

    const allChips = chipsContainer.locator('[data-testid^="btn-insert-action-variable-"]');
    await expect(allChips).toHaveCount(2);
    await expect(allChips.nth(0)).toHaveAttribute('data-testid', 'btn-insert-action-variable-ENV');
    await expect(allChips.nth(1)).toHaveAttribute('data-testid', 'btn-insert-action-variable-ROLE');

    const envChip = panel.locator($('btn-insert-action-variable-ENV'));
    const roleChip = panel.locator($('btn-insert-action-variable-ROLE'));
    await expect(envChip).toHaveText('{{$ENV}}');
    await expect(envChip).toHaveAccessibleName('Insert {{$ENV}}');
    await expect(envChip).toHaveAttribute('type', 'button');
    await expect(roleChip).toHaveText('{{$ROLE}}');
    await expect(roleChip).toHaveAccessibleName('Insert {{$ROLE}}');
    await expect(roleChip).toHaveAttribute('type', 'button');

    // Privacy check (§1.4): tooltip never exposes live values from the tab.
    await panel.click($('btn-variable-syntax-help'));
    const tooltip = panel.locator($('tooltip-variable-syntax'));
    await expect(tooltip).toBeVisible();
    await expect(tooltip).not.toContainText('prod');
    await expect(tooltip).not.toContainText('admin');
    await panel.keyboard.press('Escape');
    await expect(tooltip).not.toBeVisible();

    // Type "[]" and place caret between "[" and "]".
    const input = panel.locator($('input-banner-text'));
    await input.fill('[]');
    await input.evaluate((el: HTMLInputElement) => {
      el.focus();
      el.setSelectionRange(1, 1);
    });

    // Click ENV chip -> inserts "{{$ENV}}" at caret with no extra spaces.
    await envChip.click();
    await expect(input).toHaveValue('[{{$ENV}}]');
    await expect(input).toBeFocused();

    // Caret must sit immediately after the inserted token (index 1 + 8 = 9).
    const selection = await input.evaluate((el: HTMLInputElement) => ({
      start: el.selectionStart,
      end: el.selectionEnd,
    }));
    expect(selection).toEqual({ start: 9, end: 9 });

    // Live preview resolves {{$ENV}} to "prod" when Tab Context is ready.
    await expect(panel.locator($('preview-banner'))).toHaveText('[prod]', { timeout: 5000 });

    // Save action and save configuration -> stored content keeps literal token, never "prod".
    await panel.click($('btn-save-action'));
    await panel.click($('btn-save-config'));
    await expect(panel.locator($('view-add-config'))).toHaveCount(0);

    const configs = await storedConfigs(panel);
    expect(configs).toHaveLength(1);
    expect(configs[0].actions).toHaveLength(1);
    expect(configs[0].actions[0].text).toBe('[{{$ENV}}]');
    expect(configs[0].actions[0].text).not.toContain('prod');

    await panel.close();
  });

  test('Scenario 6: Clicking a quick-insert chip clears required-field error, replaces selected text, and appends when unfocused', async ({
    context,
    extensionId,
  }) => {
    const panel = await context.newPage();
    await panel.goto(`chrome-extension://${extensionId}/index.html`);
    await openAddConfigForm(panel);
    await panel.fill($('input-config-name'), 'Corner Badge Chips');
    await panel.fill($('input-config-domain'), 'app.labeler.test');
    await addExtraction(panel, 0, { source: 'query', key: 'env', targetVariable: 'ENV' });

    await ensureActionEditorOpen(panel);
    await panel.selectOption($('select-action-type'), 'corner-badge');

    const input = panel.locator($('input-badge-text'));
    const error = panel.locator($('error-badge-text'));
    const envChip = panel.locator($('btn-insert-action-variable-ENV'));

    // Empty input blocks saving and shows error-badge-text above the quick-insert chips (§1.6).
    await expect(input).toHaveValue('');
    await panel.click($('btn-save-action'));
    await expect(error).toBeVisible();
    const errorBox = await error.boundingBox();
    const chipsBox = await panel.locator($('action-variable-chips')).boundingBox();
    expect(errorBox).not.toBeNull();
    expect(chipsBox).not.toBeNull();
    expect(chipsBox!.y).toBeGreaterThanOrEqual(errorBox!.y + errorBox!.height - 1);

    // Clicking chip inserts {{$ENV}} and clears error immediately.
    await envChip.click();
    await expect(input).toHaveValue('{{$ENV}}');
    await expect(error).toHaveCount(0);
    await expect(input).toBeFocused();

    // Select all text and click chip -> replaces selection instead of duplicating.
    await input.evaluate((el: HTMLInputElement) => {
      el.focus();
      el.setSelectionRange(0, el.value.length);
    });
    await envChip.click();
    await expect(input).toHaveValue('{{$ENV}}');
    await expect(input).toBeFocused();

    // Unfocused append (§1.7): reopen an action with existing text without focusing input first.
    await input.fill('ENV:');
    await panel.click($('btn-save-action'));
    await expect(panel.locator($('corner-badge-options'))).toHaveCount(0);

    await panel.click($('btn-action-menu-0'));
    await panel.click($('btn-edit-action-0'));
    await expect(input).toHaveValue('ENV:');
    await expect(input).not.toBeFocused();

    await envChip.click();
    await expect(input).toHaveValue('ENV:{{$ENV}}');
    await expect(input).toBeFocused();

    await panel.close();
  });

  test('Scenario 7: Stage 2 extraction and Stage 3 transformation changes live-update chips and tooltip without discarding typed action text', async ({
    context,
    extensionId,
  }) => {
    const panel = await context.newPage();
    await panel.goto(`chrome-extension://${extensionId}/index.html`);
    await openAddConfigForm(panel);

    await ensureActionEditorOpen(panel);
    await panel.selectOption($('select-action-type'), 'diagonal-banner');

    const input = panel.locator($('input-diagonal-text'));
    await input.fill('ALERT: ');
    await expect(panel.locator($('action-variable-chips'))).toHaveCount(0);

    // Add Stage 2 extraction assigning REGION while Action Editor stays open.
    await addExtraction(panel, 0, { source: 'query', key: 'region', targetVariable: 'REGION' });

    await expect(panel.locator($('action-variable-chips'))).toBeVisible();
    await expect(panel.locator($('btn-insert-action-variable-REGION'))).toHaveText('{{$REGION}}');
    await expect(input).toHaveValue('ALERT: ');

    // Tooltip footer also updates live from empty-state to declared-variable guidance.
    await panel.click($('btn-variable-syntax-help'));
    await expect(panel.locator($('tooltip-variable-syntax'))).toContainText('Missing variables show as blank');
    await panel.keyboard.press('Escape');

    // Add Stage 3 transformation targeting REGION_UP -> appears live after REGION without discarding text.
    await panel.click($('btn-add-transformation'));
    const stepRow = panel.locator('[data-testid^="transformation-step-"]').first();
    await stepRow.locator('[data-testid^="input-transformation-target-"]').fill('REGION_UP');

    const allChips = panel.locator($('action-variable-chips')).locator('[data-testid^="btn-insert-action-variable-"]');
    await expect(allChips).toHaveCount(2);
    await expect(allChips.nth(0)).toHaveAttribute('data-testid', 'btn-insert-action-variable-REGION');
    await expect(allChips.nth(1)).toHaveAttribute('data-testid', 'btn-insert-action-variable-REGION_UP');
    await expect(panel.locator($('btn-insert-action-variable-REGION_UP'))).toHaveText('{{$REGION_UP}}');
    await expect(input).toHaveValue('ALERT: ');

    await panel.close();
  });

  test('Scenario 8: Existing placeholders remain unchanged and Formula mode variable buttons coexist without duplicate test IDs', async ({
    context,
    extensionId,
  }) => {
    const panel = await context.newPage();
    await panel.goto(`chrome-extension://${extensionId}/index.html`);
    await openAddConfigForm(panel);
    await addExtraction(panel, 0, { source: 'query', key: 'env', targetVariable: 'ENV' });

    await ensureActionEditorOpen(panel);

    // Check diagonal_banner placeholder remains unchanged.
    await panel.selectOption($('select-action-type'), 'diagonal-banner');
    await expect(panel.locator($('input-diagonal-text'))).toHaveAttribute('placeholder', 'e.g. PROD {{$ENV}}');

    // Switch to corner_badge and check placeholder remains unchanged.
    await panel.selectOption($('select-action-type'), 'corner-badge');
    await expect(panel.locator($('input-badge-text'))).toHaveAttribute('placeholder', 'e.g. LIVE DB');

    // Open "Only when…" in Formula mode.
    await panel.click($('btn-condition-only-when'));
    await panel.click($('tab-condition-formula'));

    const actionChip = panel.locator($('btn-insert-action-variable-ENV'));
    const formulaChip = panel.locator($('btn-insert-variable-ENV'));

    await expect(actionChip).toHaveCount(1);
    await expect(actionChip).toHaveText('{{$ENV}}');
    await expect(formulaChip).toHaveCount(1);
    // Formula mode buttons show "$ENV" plus optional Tab Context value hint (condition-workbench/spec.md §1.8).
    await expect(formulaChip).toContainText('$ENV');
    await expect(formulaChip).not.toContainText('{{$ENV}}');

    // Verify each button inserts into its own target with its own syntax.
    await actionChip.click();
    await expect(panel.locator($('input-badge-text'))).toHaveValue('{{$ENV}}');
    await formulaChip.click();
    await expect(panel.locator($('input-action-predicate'))).toHaveValue('$ENV');

    await panel.close();
  });

  test('Layout: Open tooltip and wrapped quick-insert chips stay within a narrow 380px side panel without horizontal overflow', async ({
    context,
    extensionId,
  }) => {
    const panel = await context.newPage();
    await panel.setViewportSize({ width: 380, height: 800 });
    await panel.goto(`chrome-extension://${extensionId}/index.html`);
    await openAddConfigForm(panel);

    const vars = ['ENV', 'ROLE', 'TENANT', 'REGION', 'CLUSTER_NAME'];
    for (let i = 0; i < vars.length; i++) {
      await addExtraction(panel, i, { source: 'query', key: vars[i].toLowerCase(), targetVariable: vars[i] });
    }

    await ensureActionEditorOpen(panel);
    await panel.selectOption($('select-action-type'), 'banner');

    // Open tooltip and measure geometry against viewport and field container.
    await panel.click($('btn-variable-syntax-help'));
    const tooltip = panel.locator($('tooltip-variable-syntax'));
    await expect(tooltip).toBeVisible();

    const geometry = await panel.evaluate(() => {
      const docEl = document.documentElement;
      const tooltipEl = document.querySelector('[data-testid="tooltip-variable-syntax"]') as HTMLElement | null;
      const inputEl = document.querySelector('[data-testid="input-banner-text"]') as HTMLElement | null;
      const chipsEl = document.querySelector('[data-testid="action-variable-chips"]') as HTMLElement | null;
      if (!tooltipEl || !inputEl || !chipsEl) {
        return null;
      }

      const tooltipRect = tooltipEl.getBoundingClientRect();
      const inputRect = inputEl.getBoundingClientRect();
      const chipsRect = chipsEl.getBoundingClientRect();
      const fieldContainer = inputEl.parentElement;
      const containerRect = fieldContainer ? fieldContainer.getBoundingClientRect() : inputRect;

      return {
        docScrollWidth: docEl.scrollWidth,
        docClientWidth: docEl.clientWidth,
        viewportWidth: window.innerWidth,
        tooltipLeft: tooltipRect.left,
        tooltipRight: tooltipRect.right,
        tooltipWidth: tooltipRect.width,
        containerLeft: containerRect.left,
        containerRight: containerRect.right,
        containerWidth: containerRect.width,
        chipsScrollWidth: chipsEl.scrollWidth,
        chipsClientWidth: chipsEl.clientWidth,
        chipsRight: chipsRect.right,
        chipLigatures: window.getComputedStyle(
          chipsEl.querySelector('[data-testid^="btn-insert-action-variable-"]') as HTMLElement,
        ).fontVariantLigatures,
      };
    });

    expect(geometry).not.toBeNull();
    // No document horizontal overflow.
    expect(geometry!.docScrollWidth).toBeLessThanOrEqual(geometry!.docClientWidth + 1);
    // Tooltip stays within the 380px viewport and within the field container width.
    expect(geometry!.tooltipLeft).toBeGreaterThanOrEqual(0);
    expect(geometry!.tooltipRight).toBeLessThanOrEqual(geometry!.viewportWidth + 1);
    expect(geometry!.tooltipLeft).toBeGreaterThanOrEqual(geometry!.containerLeft - 2);
    expect(geometry!.tooltipRight).toBeLessThanOrEqual(geometry!.containerRight + 2);
    // Quick-insert chips wrap without horizontal scrolling and disable ligatures (§1.6).
    expect(geometry!.chipsScrollWidth).toBeLessThanOrEqual(geometry!.chipsClientWidth + 1);
    expect(geometry!.chipsRight).toBeLessThanOrEqual(geometry!.viewportWidth + 1);
    expect(geometry!.chipLigatures).toBe('none');

    await panel.close();
  });
});
