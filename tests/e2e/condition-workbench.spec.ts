import { test, expect, BASE_PORT, LIBRARY_KEY } from './fixtures/extension';

/**
 * Condition Workbench E2E tests (specs/06-user-interface/condition-workbench/spec.md).
 * Validates Visual mode, Formula mode, result line, test values simulator,
 * suggestions, and save behavior against live mock state pages.
 */

const STATE_SITE = `http://state.labeler.test:${BASE_PORT}/?clear=1&local.env=prod&local.role=viewer`;

test.describe('Condition Workbench', () => {
  test('A new action is unconditional and opens on Always mode', async ({ currentTab }) => {
    const { windowId } = await currentTab.openWindow(STATE_SITE);
    const panel = await currentTab.openSidePanel(windowId);

    await panel.click('[data-testid="btn-header-add"]');
    await panel.fill('[data-testid="input-config-name"]', 'State Site');
    await panel.fill('[data-testid="input-config-domain"]', 'state.labeler.test');

    // Add extractions
    await panel.click('[data-testid="btn-add-extraction"]');
    await panel.locator('[data-testid="extraction-row-source-0"]').selectOption('local-storage');
    await panel.fill('[data-testid="extraction-row-storageKey-0"]', 'env');
    await panel.fill('[data-testid="extraction-row-targetVariable-0"]', 'ENV');

    // Add banner action
    await panel.locator('[data-testid="select-action-type"]').selectOption('banner');
    await panel.fill('[data-testid="input-banner-text"]', 'PRODUCTION');

    // Workbench check
    await expect(panel.locator('[data-testid="btn-condition-always"]')).toBeChecked();
    await expect(panel.locator('[data-testid="condition-result"]')).toHaveAttribute('data-state', 'always');
    await expect(panel.locator('[data-testid="condition-result"]')).toContainText('No condition');

    await panel.close();
  });

  test('A visual row writes the canonical formula and updates live result', async ({ currentTab }) => {
    const { windowId } = await currentTab.openWindow(STATE_SITE);
    const panel = await currentTab.openSidePanel(windowId);

    await panel.click('[data-testid="btn-header-add"]');
    await panel.fill('[data-testid="input-config-name"]', 'Visual Row Canonical');
    await panel.fill('[data-testid="input-config-domain"]', 'state.labeler.test');

    // Add extractions for ENV and ROLE
    await panel.click('[data-testid="btn-add-extraction"]');
    await panel.locator('[data-testid="extraction-row-source-0"]').selectOption('local-storage');
    await panel.fill('[data-testid="extraction-row-storageKey-0"]', 'env');
    await panel.fill('[data-testid="extraction-row-targetVariable-0"]', 'ENV');

    await panel.click('[data-testid="btn-add-extraction"]');
    await panel.locator('[data-testid="extraction-row-source-1"]').selectOption('local-storage');
    await panel.fill('[data-testid="extraction-row-storageKey-1"]', 'role');
    await panel.fill('[data-testid="extraction-row-targetVariable-1"]', 'ROLE');

    // Add banner action
    await panel.locator('[data-testid="select-action-type"]').selectOption('banner');
    await panel.fill('[data-testid="input-banner-text"]', 'NOT ADMIN');

    // Switch to Only when…
    await panel.locator('[data-testid="btn-condition-only-when"]').click();
    await expect(panel.locator('[data-testid="tab-condition-visual"]')).toBeVisible();

    // Configure row 0: $ROLE is not admin
    await panel.locator('[data-testid="select-condition-variable-0"]').selectOption('ROLE');
    await panel.locator('[data-testid="select-condition-test-0"]').selectOption('is not');
    await panel.fill('[data-testid="input-condition-value-0"]', 'admin');

    // Switch to formula to verify canonical formula
    await panel.locator('[data-testid="tab-condition-formula"]').click();
    await expect(panel.locator('[data-testid="input-action-predicate"]')).toHaveValue("$ROLE != 'admin'");
    await expect(panel.locator('[data-testid="condition-result"]')).toHaveAttribute('data-state', 'shows');

    await panel.close();
  });

  test('Result line names deciding clause and handles missing values', async ({ currentTab }) => {
    const { windowId } = await currentTab.openWindow(STATE_SITE);
    const panel = await currentTab.openSidePanel(windowId);

    await panel.click('[data-testid="btn-header-add"]');
    await panel.fill('[data-testid="input-config-name"]', 'Deciding Clause');
    await panel.fill('[data-testid="input-config-domain"]', 'state.labeler.test');

    await panel.click('[data-testid="btn-add-extraction"]');
    await panel.locator('[data-testid="extraction-row-source-0"]').selectOption('local-storage');
    await panel.fill('[data-testid="extraction-row-storageKey-0"]', 'env');
    await panel.fill('[data-testid="extraction-row-targetVariable-0"]', 'ENV');

    await panel.click('[data-testid="btn-add-extraction"]');
    await panel.locator('[data-testid="extraction-row-source-1"]').selectOption('local-storage');
    await panel.fill('[data-testid="extraction-row-storageKey-1"]', 'role');
    await panel.fill('[data-testid="extraction-row-targetVariable-1"]', 'ROLE');

    await panel.click('[data-testid="btn-add-extraction"]');
    await panel.locator('[data-testid="extraction-row-source-2"]').selectOption('local-storage');
    await panel.fill('[data-testid="extraction-row-storageKey-2"]', 'debug');
    await panel.fill('[data-testid="extraction-row-targetVariable-2"]', 'DEBUG');

    await panel.locator('[data-testid="select-action-type"]').selectOption('banner');
    await panel.fill('[data-testid="input-banner-text"]', 'BANNER');

    await panel.locator('[data-testid="btn-condition-only-when"]').click();
    await panel.locator('[data-testid="tab-condition-formula"]').click();

    // Hidden condition naming deciding clause ($ROLE is "viewer")
    const predicate = panel.locator('[data-testid="input-action-predicate"]');
    await predicate.fill("$ENV == 'prod' and $ROLE == 'admin'");
    await expect(panel.locator('[data-testid="condition-result"]')).toHaveAttribute('data-state', 'hidden');
    await expect(panel.locator('[data-testid="condition-result"]')).toContainText("False: $ROLE == 'admin'");
    await expect(panel.locator('[data-testid="condition-result"]')).toContainText('$ROLE is "viewer"');

    // Missing value
    await predicate.fill('$DEBUG');
    await expect(panel.locator('[data-testid="condition-result"]')).toHaveAttribute('data-state', 'hidden');
    await expect(panel.locator('[data-testid="condition-result"]')).toContainText('$DEBUG is missing');

    await panel.close();
  });

  test('Complex predicates open in Formula mode and preserve whitespace', async ({ seedConfigurations, currentTab }) => {
    const config = {
      id: 'complex-pred',
      name: 'Complex Predicate',
      triggers: [{ type: 'host', pattern: 'state.labeler.test' }],
      extractions: [
        { type: 'local-storage', key: 'env', targetVariable: 'ENV' },
        { type: 'local-storage', key: 'role', targetVariable: 'ROLE' },
        { type: 'local-storage', key: 'debug', targetVariable: 'DEBUG' },
      ],
      actions: [
        {
          type: 'banner',
          position: 'top',
          text: 'COMPLEX',
          predicate: '$ENV == \'prod\' and $ROLE == \'admin\' or $DEBUG',
        },
        {
          type: 'banner',
          position: 'bottom',
          text: 'SPACED',
          predicate: '( $ENV=="prod" )',
        },
      ],
    };

    await seedConfigurations([config]);
    const { windowId } = await currentTab.openWindow(STATE_SITE);
    const panel = await currentTab.openSidePanel(windowId);

    // Navigate to manage view and edit the configuration
    await panel.click('[data-testid="btn-header-manage"]');
    await panel.locator('[data-testid^="menu-trigger-"]').first().click();
    await panel.locator('[data-testid="menu-item-edit"], button:has-text("Edit")').first().click();

    // Edit action #1 (complex predicate)
    await panel.locator('[data-testid="btn-action-menu-0"]').click();
    await panel.locator('[data-testid="btn-edit-action-0"]').click();

    // Verify Formula mode is active and Visual tab is disabled
    await expect(panel.locator('[data-testid="tab-condition-visual"]')).toBeDisabled();
    await expect(panel.locator('[data-testid="notice-condition-visual-unavailable"]')).toBeVisible();

    await panel.click('[data-testid="btn-cancel-action"]');

    // Edit action #2 (preserved whitespace)
    await panel.locator('[data-testid="btn-action-menu-1"]').click();
    await panel.locator('[data-testid="btn-edit-action-1"]').click();

    // Opens in visual, switch to formula, should preserve original spacing
    await panel.locator('[data-testid="tab-condition-formula"]').click();
    await expect(panel.locator('[data-testid="input-action-predicate"]')).toHaveValue('( $ENV=="prod" )');

    await panel.close();
  });

  test('XOR join is offered only when row count is exactly 2', async ({ currentTab }) => {
    const { windowId } = await currentTab.openWindow(STATE_SITE);
    const panel = await currentTab.openSidePanel(windowId);

    await panel.click('[data-testid="btn-header-add"]');
    await panel.fill('[data-testid="input-config-name"]', 'XOR Join');
    await panel.fill('[data-testid="input-config-domain"]', 'state.labeler.test');

    await panel.click('[data-testid="btn-add-extraction"]');
    await panel.locator('[data-testid="extraction-row-source-0"]').selectOption('query');
    await panel.fill('[data-testid="extraction-row-queryKey-0"]', 'env');
    await panel.fill('[data-testid="extraction-row-targetVariable-0"]', 'ENV');

    await panel.locator('[data-testid="select-action-type"]').selectOption('banner');
    await panel.fill('[data-testid="input-banner-text"]', 'XOR TEST');

    await panel.locator('[data-testid="btn-condition-only-when"]').click();

    // Initial 1 row -> join select not visible
    await expect(panel.locator('[data-testid="select-condition-join"]')).toHaveCount(0);

    // Add 2nd row -> join select visible with XOR option
    await panel.locator('[data-testid="btn-add-condition"]').click();
    const joinSelect = panel.locator('[data-testid="select-condition-join"]');
    await expect(joinSelect).toBeVisible();
    await expect(joinSelect.locator('option[value="xor"]')).toHaveCount(1);

    // Add 3rd row -> XOR option must not be available
    await panel.locator('[data-testid="btn-add-condition"]').click();
    await expect(joinSelect.locator('option[value="xor"]')).toHaveCount(0);

    await panel.close();
  });

  test('Row error blocks saving action and configuration', async ({ currentTab }) => {
    const { windowId } = await currentTab.openWindow(STATE_SITE);
    const panel = await currentTab.openSidePanel(windowId);

    await panel.click('[data-testid="btn-header-add"]');
    await panel.fill('[data-testid="input-config-name"]', 'Row Error Block');
    await panel.fill('[data-testid="input-config-domain"]', 'state.labeler.test');

    await panel.click('[data-testid="btn-add-extraction"]');
    await panel.locator('[data-testid="extraction-row-source-0"]').selectOption('query');
    await panel.fill('[data-testid="extraction-row-queryKey-0"]', 'env');
    await panel.fill('[data-testid="extraction-row-targetVariable-0"]', 'ENV');

    await panel.locator('[data-testid="select-action-type"]').selectOption('banner');
    await panel.fill('[data-testid="input-banner-text"]', 'BANNER');

    // Switch to Only when… creates a row with empty value
    await panel.locator('[data-testid="btn-condition-only-when"]').click();
    await expect(panel.locator('[data-testid="error-condition-row-0"]')).toContainText('Type a value');

    // Save configuration directly -> blocked
    await panel.click('[data-testid="btn-save-config"]');
    await expect(panel.locator('[data-testid="view-add-config"]')).toBeVisible();

    // Save action directly -> blocked
    await panel.click('[data-testid="btn-save-action"]');
    await expect(panel.locator('[data-testid="view-add-config"]')).toBeVisible();

    await panel.close();
  });

  test('Test values simulator overrides result line without modifying stored configuration', async ({ currentTab }) => {
    const { windowId } = await currentTab.openWindow(STATE_SITE);
    const panel = await currentTab.openSidePanel(windowId);

    await panel.click('[data-testid="btn-header-add"]');
    await panel.fill('[data-testid="input-config-name"]', 'Simulator');
    await panel.fill('[data-testid="input-config-domain"]', 'state.labeler.test');

    await panel.click('[data-testid="btn-add-extraction"]');
    await panel.locator('[data-testid="extraction-row-source-0"]').selectOption('local-storage');
    await panel.fill('[data-testid="extraction-row-storageKey-0"]', 'role');
    await panel.fill('[data-testid="extraction-row-targetVariable-0"]', 'ROLE');

    await panel.locator('[data-testid="select-action-type"]').selectOption('banner');
    await panel.fill('[data-testid="input-banner-text"]', 'ADMIN ONLY');

    await panel.locator('[data-testid="btn-condition-only-when"]').click();
    await panel.locator('[data-testid="tab-condition-formula"]').click();
    await panel.fill('[data-testid="input-action-predicate"]', "$ROLE == 'admin'");

    // Result without test values: hidden (ROLE is viewer)
    const result = panel.locator('[data-testid="condition-result"]');
    await expect(result).toHaveAttribute('data-state', 'hidden');

    // Open test values section
    await panel.locator('[data-testid="section-test-values"] summary').click();

    // Set ROLE state to Text 'admin'
    await panel.locator('[data-testid="select-test-value-state-ROLE"]').selectOption('Text');
    await panel.fill('[data-testid="input-test-value-ROLE"]', 'admin');

    // Result with test values: shows and prefixed with 'With test values:'
    await expect(result).toHaveAttribute('data-state', 'shows');
    await expect(result).toContainText('With test values:');

    // Reset button returns to From tab
    await panel.locator('[data-testid="btn-reset-test-values"]').click();
    await expect(result).toHaveAttribute('data-state', 'hidden');
    await expect(result).not.toContainText('With test values:');

    await panel.close();
  });

  test('Switching to Always omits predicate on save and preserves condition in memory', async ({ currentTab }) => {
    const { windowId } = await currentTab.openWindow(STATE_SITE);
    const panel = await currentTab.openSidePanel(windowId);

    await panel.click('[data-testid="btn-header-add"]');
    await panel.fill('[data-testid="input-config-name"]', 'Always Omit Predicate');
    await panel.fill('[data-testid="input-config-domain"]', 'state.labeler.test');

    await panel.click('[data-testid="btn-add-extraction"]');
    await panel.locator('[data-testid="extraction-row-source-0"]').selectOption('query');
    await panel.fill('[data-testid="extraction-row-queryKey-0"]', 'role');
    await panel.fill('[data-testid="extraction-row-targetVariable-0"]', 'ROLE');

    await panel.locator('[data-testid="select-action-type"]').selectOption('banner');
    await panel.fill('[data-testid="input-banner-text"]', 'BANNER');

    // Set condition
    await panel.locator('[data-testid="btn-condition-only-when"]').click();
    await panel.locator('[data-testid="tab-condition-formula"]').click();
    await panel.fill('[data-testid="input-action-predicate"]', "$ROLE == 'admin'");

    // Switch to Always
    await panel.locator('[data-testid="btn-condition-always"]').click();

    // Switch back to Only when… -> restored
    await panel.locator('[data-testid="btn-condition-only-when"]').click();
    await panel.locator('[data-testid="tab-condition-formula"]').click();
    await expect(panel.locator('[data-testid="input-action-predicate"]')).toHaveValue("$ROLE == 'admin'");

    // Switch to Always and save
    await panel.locator('[data-testid="btn-condition-always"]').click();
    await panel.click('[data-testid="btn-save-action"]');
    await panel.click('[data-testid="btn-save-config"]');
    await expect(panel.locator('[data-testid="view-add-config"]')).toHaveCount(0);

    // Verify saved configuration in storage has no predicate key for the action
    const stored = await panel.evaluate((key) => chrome.storage.local.get(key), LIBRARY_KEY);
    const lib = stored[LIBRARY_KEY] as { configurations?: Array<{ actions: Array<{ predicate?: unknown }> }> } | undefined;
    const confs = lib?.configurations ?? [];
    expect(confs[0].actions[0].predicate).toBeUndefined();

    await panel.close();
  });
});
