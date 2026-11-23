# Specification: 06.D2 - Dropdown Menu Style (Design-System Pattern)

Every dropdown in the side panel uses **one menu style**. This covers the action menus (`EllipsisMenu`, on action cards and configuration cards) and the open list of every native `<select>`. The reference is the action card menu (`specs/06-user-interface/multiple-actions/spec.md` §3, Action Menu).

## 1. Functional Requirements

1. **Tokens**:
   - The style is set by the `--menu-*` CSS custom properties in `src/index.css`. Components and selects read the tokens and never hard-code menu colors, radii or spacing.

     | Token | Value (light) | Use |
     |---|---|---|
     | `--menu-bg` | `--bg-panel` | List background |
     | `--menu-border` | `--border-card` | 1px list border |
     | `--menu-radius` | `6px` | List corner radius |
     | `--menu-padding` | `4px` | Space inside the list |
     | `--menu-gap` | `2px` | Space between items |
     | `--menu-shadow` | soft shadow (stronger in dark theme) | List elevation |
     | `--menu-item-padding` | `6px 10px` | Item padding |
     | `--menu-item-radius` | `4px` | Item corner radius |
     | `--menu-item-font-size` / `--menu-item-font-weight` | `12px` / `500` | Item text |
     | `--menu-item-hover-bg` | `--bg-card-hover` | Item hover and keyboard focus |
     | `--menu-item-selected-bg` / `--menu-item-selected-text` | `--green-light` / `--green-text` | The selected option of a select |

   - The tokens are declared on `:root` and on every `[data-theme]` element, so a nested theme resolves them to its own colors.

2. **Native selects**:
   - Selects stay native `<select>` elements (keyboard, screen readers, form values and `selectOption` in tests are unchanged).
   - In browsers that support the customizable select (`appearance: base-select`, Chrome 135+), the open list uses the menu style: same background, border, radius, shadow and padding as the action menu, and the same item padding, radius, font size and weight. The selected option has the selected background and text color. Keyboard focus shows the action menu focus ring (2px solid `--orange-accent`) on every option, the selected one included. The browser checkmark is hidden. A chevron icon turns over while the list is open.
   - The closed select keeps the look of its own class (`.form-select`, `.form-text-input`, `.tree-input`, `.tree-op-select`) and the height of the text inputs next to it.
   - Browsers without the customizable select show the native list. Nothing else changes.

3. **Storybook**:
   - `Design System/Dropdown Menus` shows the action menu and each select kind side by side, in the light and dark themes.

## 2. UI Testability

- `src/menu-style.test.ts` checks that the action menu and the select list read the same tokens.
- `tests/e2e/dropdown-style.spec.ts` checks the rendered style in the side panel. The select test runs only in a browser with the customizable select. The pinned Playwright (1.62.1, Chromium 151) supports it, so the test runs. In an older browser the test is skipped with a reason.

## 3. Acceptance Criteria

```gherkin
@ui @design-system
Feature: One dropdown menu style

  Scenario: The action menu uses the menu tokens
    Given the Edit Configuration View with 2 actions
    When the user hovers over "btn-action-menu-0"
    Then the open menu must have the --menu-bg background, --menu-border border, --menu-radius radius and --menu-padding padding

  Scenario: A select list looks like the action menu
    Given a browser that supports appearance: base-select
    When the user opens "select-action-type"
    Then the list must have the same background, radius and padding as the action menu
    And each option must have the same padding, radius, font size and font weight as an action menu item
    And the selected option must have the --menu-item-selected-bg background and --menu-item-selected-text color
    And the option with keyboard focus must show a 2px solid focus ring
    And picking an option must set the select value and close the list
