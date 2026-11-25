# Specification: 04.3 - Corner Badges

## 1. Functional Requirements
1. **Corner Anchoring**: Pins a compact indicator badge inside the isolated Shadow DOM host (`#__labeler_indicator_host__`) to one of four corners: `top-left`, `top-right`, `bottom-left`, or `bottom-right`.
2. **Visual Presentation**: Badges can be rendered as angled ribbons or rounded pill tags.
3. **Variable Support**: Badge text supports variable interpolation (e.g. `"$CLUSTER"`).
4. **Testability Identifier**: The badge element must carry `data-testid="indicator-corner-badge"`.
5. **Editor Identifiers**: In the side panel action editor (Stage 4), the corner badge fields use their own test IDs, never the banner ones: `corner-badge-options` (the field group), `select-badge-corner`, `input-badge-text`, `input-badge-color-picker`, `input-badge-color` and `preview-corner-badge`.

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
  "style": "pill",
  "opacity": 1.0
}
```

### JSON Compatibility Contract
- `type` must equal `"corner_badge"` (with `"badge"` and `"cornerBadge"` supported for backwards compatibility).
- `corner` must be one of `"top-left"`, `"top-right"`, `"bottom-left"`, or `"bottom-right"`.
- `text` is required.
- `style` can be `"pill"` or `"ribbon"`; defaults to `"pill"`.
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
```
