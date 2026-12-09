# Specification: 04.3 - Corner Badges

## 1. Functional Requirements
1. **Corner Anchoring**: Pins a compact indicator badge inside the isolated Shadow DOM host (`#__labeler_indicator_host__`) to one of four corners: `top-left`, `top-right`, `bottom-left`, or `bottom-right`.
2. **Visual Presentation**: Badges are rendered as rounded pill tags. An angled ribbon across a corner is a separate action type, `diagonal_banner` (`specs/04-action/diagonal-banner/spec.md`).
3. **Variable Support**: Badge text supports variable interpolation (e.g. `"$CLUSTER"`).
4. **Testability Identifier**: The badge element must carry `data-testid="indicator-corner-badge"`.
5. **Editor Identifiers**: In the side panel action editor (Stage 4), the corner badge fields use their own test IDs, never the banner ones: `corner-badge-options` (the field group), `select-badge-corner`, `input-badge-text`, `input-badge-color-picker`, `input-badge-color`, `preview-corner-badge` and `error-badge-text`.
6. **Editor Preview Placeholder**: While Badge Text is empty or only whitespace, the editor preview (`preview-corner-badge`) shows the prompt `(Enter badge text...)`, never a sample value such as `LIVE DB`, so it cannot be mistaken for text the user typed. The sample value stays only as the input's `placeholder` attribute (`e.g. LIVE DB`).
7. **Required Badge Text**: Badge Text is required. While it is empty or only whitespace, Save Action does not save the action, the editor stays open, and the error `Badge text is required` shows under the field (`error-badge-text`). Save Configuration with the editor open is blocked by the same check. When Save Configuration is blocked for any other reason (for example an empty configuration name) while Badge Text is empty, the same error shows at the same time, the same as for Banner Text. Typing in Badge Text clears the error.

---

## 2. Configuration Schema (JSON)

Corner badges are declared as items within the configuration's `actions` array:

```json
{
  "type": "corner_badge",
  "corner": "top-right",
  "text": "STAGING",
  "color": "#F57C00",
  "textColor": "#FFFFFF",
  "opacity": 1.0
}
```

### JSON Compatibility Contract
- `type` must equal `"corner_badge"` (with `"badge"` and `"cornerBadge"` supported for backwards compatibility).
- `corner` must be one of `"top-left"`, `"top-right"`, `"bottom-left"`, or `"bottom-right"`.
- `text` is required.
- `style` is a deprecated optional field. It is read and kept when present, but it has no effect: every badge is a pill. Configurations with `"style": "ribbon"` keep loading and are not migrated; use `diagonal_banner` for a ribbon.
- `opacity` is an optional number from `0.0` to `1.0` (defaults to `1.0`).

---

## 3. Acceptance Criteria & Validation

```gherkin
@action @badges
Feature: Corner Badges
  As a user
  I want compact badges in page corners
  So that I have persistent environment flags that consume minimal screen space

  Scenario Outline: Pinning badges to different corners
    Given a badge action configured for corner "<corner>" with text "<text>"
    When the badge is injected into the page
    Then the badge element with data-testid "indicator-corner-badge" must be anchored to "<corner>"
    And the badge text must read "<text>"

    Examples:
      | corner        | text      |
      | top-right     | STAGING   |
      | top-left      | UAT       |

  Scenario: The editor preview shows a prompt until the user types badge text
    Given the side panel action editor with action type "Corner Badge"
    And the Badge Text field is empty
    Then the preview "preview-corner-badge" must read "(Enter badge text...)"
    And the preview must not read "LIVE DB"
    When the user types "UAT" in "input-badge-text"
    Then the preview "preview-corner-badge" must read "UAT"
    When the user clears "input-badge-text"
    Then the preview "preview-corner-badge" must read "(Enter badge text...)"
    When the user types only spaces in "input-badge-text"
    Then the preview "preview-corner-badge" must read "(Enter badge text...)"

  Scenario Outline: Empty badge text blocks Save Action
    Given the side panel action editor with action type "Corner Badge"
    And "input-badge-text" contains <text>
    When the user clicks "btn-save-action"
    Then the action must not be saved
    And the editor must stay open
    And the error "error-badge-text" must read "Badge text is required"
    When the user types "UAT" in "input-badge-text"
    And the user clicks "btn-save-action"
    Then the editor must close
    And the action list must contain the corner badge action with text "UAT"

    Examples:
      | text  |
      | ""    |
      | "   " |

  Scenario: A blocked Save Configuration also marks empty badge text
    Given a new configuration with an empty name
    And the side panel action editor with action type "Corner Badge" and an empty "input-badge-text"
    When the user clicks "btn-save-config"
    Then the error "error-config-name" must be shown
    And the error "error-badge-text" must read "Badge text is required"
    When the user types "UAT" in "input-badge-text"
    Then the error "error-badge-text" must not be shown
```
